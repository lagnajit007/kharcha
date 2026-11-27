import { beforeAll, describe, expect, it } from "vitest";
import { asAnon, asUser, createAuthUser, createTestDb, type TestDb } from "./harness";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type Line = { item_id?: string; item_name?: string; amount_paise: number };

async function save(
  db: TestDb,
  args: { amount: number; shop: string; app?: string; note?: string | null; lines?: Line[] },
) {
  const { rows } = await db.query<{ id: string }>(
    `select public.save_manual_payment($1, $2, $3::public.upi_app, $4, $5::jsonb) as id`,
    [
      args.amount,
      args.shop,
      args.app ?? "gpay",
      args.note ?? null,
      JSON.stringify(args.lines ?? []),
    ],
  );
  return rows[0].id;
}

describe("save_manual_payment", () => {
  let db: TestDb;
  let milk: string;

  beforeAll(async () => {
    db = await createTestDb();
    await createAuthUser(db, A);
    await createAuthUser(db, B);
    await asUser(db, A, async () => {
      milk = (
        await db.query<{ id: string }>(
          `insert into items (user_id, name, is_usual) values ($1, 'Milk', true) returning id`,
          [A],
        )
      ).rows[0].id;
    });
  });

  it("saves the payment, its item lines and the shop memory in one go", async () => {
    await asUser(db, A, async () => {
      const id = await save(db, {
        amount: 2000,
        shop: "Umbika Shahu",
        app: "bhim",
        note: "evening",
        lines: [{ item_id: milk, amount_paise: 2000 }],
      });
      const txn = await db.query<Record<string, unknown>>(
        `select amount_paise, direction, source, status, upi_app, note, is_transfer from transactions where id = $1`,
        [id],
      );
      expect(txn.rows[0]).toMatchObject({
        direction: "debit",
        source: "manual",
        status: "tagged",
        upi_app: "bhim",
        note: "evening",
        is_transfer: false,
      });
      expect(Number(txn.rows[0].amount_paise)).toBe(2000);

      const lines = await db.query<{ item_id: string; amount_paise: string; quantity: string }>(
        `select item_id, amount_paise, quantity from item_lines where transaction_id = $1`,
        [id],
      );
      expect(lines.rows).toHaveLength(1);
      expect(lines.rows[0].item_id).toBe(milk);

      const mem = await db.query<{
        times_seen: number;
        last_upi_app: string;
        last_amount_paise: string;
      }>(
        `select m.times_seen, m.last_upi_app, m.last_amount_paise from shop_memory m
         join shops s on s.id = m.shop_id where s.display_name = 'Umbika Shahu'`,
      );
      expect(mem.rows).toHaveLength(1);
      expect(mem.rows[0]).toMatchObject({ times_seen: 1, last_upi_app: "bhim" });
      expect(Number(mem.rows[0].last_amount_paise)).toBe(2000);
    });
  });

  it("reuses a shop by name (any case) or alias instead of duplicating it", async () => {
    await asUser(db, A, async () => {
      await db.query(`update shops set aliases = $1 where display_name = 'Umbika Shahu'`, [
        ["umbika.s@okaxis"],
      ]);
      await save(db, {
        amount: 2000,
        shop: "  umbika shahu ",
        lines: [{ item_id: milk, amount_paise: 2000 }],
      });
      await save(db, {
        amount: 2000,
        shop: "UMBIKA.S@OKAXIS",
        lines: [{ item_id: milk, amount_paise: 2000 }],
      });
      const shops = await db.query(`select id from shops where user_id = $1`, [A]);
      expect(shops.rows).toHaveLength(1);
      const mem = await db.query<{ times_seen: number }>(`select times_seen from shop_memory`);
      expect(mem.rows[0].times_seen).toBe(3);
    });
  });

  it("creates new items by name and splits one payment across them", async () => {
    await asUser(db, A, async () => {
      const id = await save(db, {
        amount: 31200,
        shop: "Zepto",
        lines: [
          { item_name: "Snacks", amount_paise: 15000 },
          { item_name: "milk", amount_paise: 6200 },
          { item_name: "Delivery fee", amount_paise: 10000 },
        ],
      });
      const lines = await db.query<{ name: string }>(
        `select i.name from item_lines l join items i on i.id = l.item_id where l.transaction_id = $1 order by i.name`,
        [id],
      );
      // "milk" matched the existing Milk item instead of creating a duplicate.
      expect(lines.rows.map((r) => r.name)).toEqual(["Delivery fee", "Milk", "Snacks"]);
      const other = await db.query<{ name: string }>(
        `select c.name from items i join categories c on c.id = i.category_id where i.name = 'Snacks'`,
      );
      expect(other.rows[0].name).toBe("Other");
    });
  });

  it("rejects item lines that don't add up to the payment, or zero lines", async () => {
    await asUser(db, A, async () => {
      await expect(
        save(db, {
          amount: 10000,
          shop: "Kirana",
          lines: [
            { item_id: milk, amount_paise: 6000 },
            { item_name: "Bread", amount_paise: 3000 },
          ],
        }),
      ).rejects.toThrow(/add up/);
      await expect(
        save(db, { amount: 1000, shop: "Kirana", lines: [{ item_id: milk, amount_paise: 0 }] }),
      ).rejects.toThrow();
      // Nothing half-saved.
      const shops = await db.query(`select 1 from shops where display_name = 'Kirana'`);
      expect(shops.rows).toHaveLength(0);
    });
  });

  it("saves a payment without items as untagged and learns nothing", async () => {
    await asUser(db, A, async () => {
      const id = await save(db, { amount: 4500, shop: "Metro card" });
      const txn = await db.query<{ status: string }>(
        `select status from transactions where id = $1`,
        [id],
      );
      expect(txn.rows[0].status).toBe("untagged");
      const mem = await db.query(
        `select 1 from shop_memory m join shops s on s.id = m.shop_id where s.display_name = 'Metro card'`,
      );
      expect(mem.rows).toHaveLength(0);
    });
  });

  it("rejects bad input", async () => {
    await asUser(db, A, async () => {
      await expect(save(db, { amount: 0, shop: "X" })).rejects.toThrow();
      await expect(save(db, { amount: 100, shop: "   " })).rejects.toThrow(/shop/i);
    });
  });

  it("follows merged items and brings back archived ones when a name is typed", async () => {
    await asUser(db, A, async () => {
      const one = async (sql: string, p: unknown[]) =>
        (await db.query<{ id: string }>(sql, p)).rows[0].id;
      const tea = await one(`insert into items (user_id, name) values ($1, 'Tea') returning id`, [
        A,
      ]);
      await db.query(
        `insert into items (user_id, name, merged_into_id, archived_at) values ($1, 'Kadak chai', $2, now())`,
        [A, tea],
      );
      const juice = await one(
        `insert into items (user_id, name, archived_at) values ($1, 'Juice', now()) returning id`,
        [A],
      );
      const id = await save(db, {
        amount: 3000,
        shop: "Tapri",
        lines: [
          { item_name: "kadak chai", amount_paise: 1000 },
          { item_name: "Juice", amount_paise: 2000 },
        ],
      });
      const lines = await db.query<{ item_id: string }>(
        `select item_id from item_lines where transaction_id = $1 order by amount_paise`,
        [id],
      );
      expect(lines.rows.map((r) => r.item_id)).toEqual([tea, juice]);
      const back = await db.query<{ archived_at: string | null }>(
        `select archived_at from items where id = $1`,
        [juice],
      );
      expect(back.rows[0].archived_at).toBeNull();
    });
  });

  it("reuses a shop that already exists instead of failing on the unique name", async () => {
    await asUser(db, A, async () => {
      // Simulates a concurrent save having just created the shop under a different spelling.
      await db.query(`insert into shops (user_id, display_name) values ($1, 'Raju Dairy')`, [A]);
      await save(db, { amount: 500, shop: "RAJU DAIRY" });
      const shops = await db.query(`select 1 from shops where lower(display_name) = 'raju dairy'`);
      expect(shops.rows).toHaveLength(1);
    });
  });

  it("never lets user B use user A's items", async () => {
    await asUser(db, B, async () => {
      await expect(
        save(db, { amount: 2000, shop: "B shop", lines: [{ item_id: milk, amount_paise: 2000 }] }),
      ).rejects.toThrow();
      const shops = await db.query(`select 1 from shops`);
      expect(shops.rows).toHaveLength(0);
    });
  });

  it("can't be called while signed out", async () => {
    await asAnon(db, async () => {
      await expect(save(db, { amount: 2000, shop: "Anon" })).rejects.toThrow();
    });
  });
});
