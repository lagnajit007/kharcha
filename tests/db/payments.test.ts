import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createAuthUser, createTestDb, type TestDb } from "./harness";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function save(db: TestDb, amount: number, shop: string, lines: unknown[] = []) {
  const { rows } = await db.query<{ id: string }>(
    `select public.save_manual_payment($1, $2, 'gpay', null, $3::jsonb) as id`,
    [amount, shop, JSON.stringify(lines)],
  );
  return rows[0].id;
}

const count = async (db: TestDb, sql: string, p: unknown[] = []) =>
  Number(
    (await db.query<{ n: string | number }>(`select count(*) as n from (${sql}) q`, p)).rows[0].n,
  );

describe("update_payment / set_transfer / spend_lines", () => {
  let db: TestDb;
  let txn: string;

  beforeAll(async () => {
    db = await createTestDb();
    await createAuthUser(db, A);
    await createAuthUser(db, B);
    await asUser(db, A, async () => {
      txn = await save(db, 2000, "Kirana", [{ item_name: "Milk", amount_paise: 2000 }]);
    });
  });

  it("edits amount, shop, app, time, note and replaces item lines atomically", async () => {
    await asUser(db, A, async () => {
      await db.query(
        `select public.update_payment($1, 5000, 'Sharma Store', 'bhim', '2026-11-20T09:30:00Z', 'fixed', $2::jsonb)`,
        [
          txn,
          JSON.stringify([
            { item_name: "Milk", amount_paise: 3000 },
            { item_name: "Bread", amount_paise: 2000 },
          ]),
        ],
      );
      const t = await db.query<Record<string, unknown>>(
        `select t.amount_paise, t.upi_app, t.note, t.status, s.display_name, t.occurred_at
         from transactions t join shops s on s.id = t.shop_id where t.id = $1`,
        [txn],
      );
      expect(t.rows[0]).toMatchObject({
        upi_app: "bhim",
        note: "fixed",
        status: "tagged",
        display_name: "Sharma Store",
      });
      expect(Number(t.rows[0].amount_paise)).toBe(5000);
      expect(await count(db, `select 1 from item_lines where transaction_id = $1`, [txn])).toBe(2);
    });
  });

  it("rejects an edit whose items don't add up, and changes nothing", async () => {
    await asUser(db, A, async () => {
      await expect(
        db.query(`select public.update_payment($1, 5000, 'X', 'gpay', now(), null, $2::jsonb)`, [
          txn,
          JSON.stringify([{ item_name: "Milk", amount_paise: 100 }]),
        ]),
      ).rejects.toThrow(/add up/);
      expect(await count(db, `select 1 from item_lines where transaction_id = $1`, [txn])).toBe(2);
    });
  });

  it("removing all items makes the payment untagged", async () => {
    await asUser(db, A, async () => {
      await db.query(
        `select public.update_payment($1, 5000, 'Sharma Store', 'bhim', now(), null, '[]'::jsonb)`,
        [txn],
      );
      const s = await db.query<{ status: string }>(
        `select status from transactions where id = $1`,
        [txn],
      );
      expect(s.rows[0].status).toBe("untagged");
    });
  });

  it("keeps item quantities when a payment is edited", async () => {
    await asUser(db, A, async () => {
      const cig = (
        await db.query<{ id: string }>(
          `insert into items (user_id, name) values ($1, 'Cigarettes') returning id`,
          [A],
        )
      ).rows[0].id;
      const t = await save(db, 4000, "Paan stall", [{ item_id: cig, amount_paise: 4000 }]);
      await db.query(
        `update item_lines set quantity = 2, unit_price_paise = 2000 where transaction_id = $1`,
        [t],
      );
      await db.query(
        `select public.update_payment($1, 4000, 'Paan stall', 'gpay', now(), 'just a note', $2::jsonb)`,
        [t, JSON.stringify([{ item_id: cig, amount_paise: 4000 }])],
      );
      const l = await db.query<{ quantity: string; unit_price_paise: string }>(
        `select quantity, unit_price_paise from item_lines where transaction_id = $1`,
        [t],
      );
      expect(Number(l.rows[0].quantity)).toBe(2);
      expect(Number(l.rows[0].unit_price_paise)).toBe(2000);
    });
  });

  it("won't let user B edit or mark user A's payment", async () => {
    await asUser(db, B, async () => {
      await expect(
        db.query(`select public.update_payment($1, 1, 'X', 'gpay', now(), null, '[]'::jsonb)`, [
          txn,
        ]),
      ).rejects.toThrow(/not found/i);
      await expect(db.query(`select public.set_transfer($1, true)`, [txn])).rejects.toThrow(
        /not found/i,
      );
    });
  });

  it("transfers and credits never count as spend", async () => {
    await asUser(db, A, async () => {
      const spent = await save(db, 1000, "Chai stall", [{ item_name: "Chai", amount_paise: 1000 }]);
      const friend = await save(db, 50000, "Rahul", []);
      await db.query(`select public.set_transfer($1, true)`, [friend]);
      await db.query(
        `insert into transactions (user_id, amount_paise, direction, occurred_at, source, status)
         values ($1, 70000, 'credit', now(), 'manual', 'untagged')`,
        [A],
      );
      const ids = (
        await db.query<{ id: string }>(`select distinct transaction_id as id from spend_lines`)
      ).rows.map((r) => r.id);
      expect(ids).toContain(spent);
      expect(ids).not.toContain(friend);
      const total = await db.query<{ s: string }>(
        `select coalesce(sum(amount_paise), 0) as s from spend_lines where transaction_id = $1`,
        [spent],
      );
      expect(Number(total.rows[0].s)).toBe(1000);

      await db.query(`select public.set_transfer($1, false)`, [friend]);
      const back = await db.query(`select 1 from spend_lines where transaction_id = $1`, [friend]);
      expect(back.rows).toHaveLength(1); // untagged spend still shows, with no item
    });
  });

  it("spend_lines only shows the caller's rows", async () => {
    await asUser(db, B, async () => {
      expect(await count(db, `select 1 from spend_lines`)).toBe(0);
    });
  });
});

describe("sample data", () => {
  let db: TestDb;
  let realTxn: string;

  beforeAll(async () => {
    db = await createTestDb();
    await createAuthUser(db, A);
    await createAuthUser(db, B);
    await asUser(db, A, async () => {
      // Real data that must survive removing the sample.
      realTxn = await save(db, 2000, "Umbika Shahu", [{ item_name: "Milk", amount_paise: 2000 }]);
    });
  });

  it("loads a realistic month, all marked as sample", async () => {
    await asUser(db, A, async () => {
      await db.query(`select public.load_sample_data()`);
      const n = await count(db, `select 1 from transactions where is_sample`);
      expect(n).toBeGreaterThanOrEqual(60);
      expect(await count(db, `select 1 from transactions where is_sample and is_transfer`)).toBe(2);
      expect(
        await count(db, `select 1 from transactions where is_sample and status = 'untagged'`),
      ).toBeGreaterThanOrEqual(3);
      // Quick-commerce orders split into several lines that add up.
      const bad = await count(
        db,
        `select t.id from transactions t join item_lines l on l.transaction_id = t.id
         where t.is_sample group by t.id, t.amount_paise having sum(l.amount_paise) <> t.amount_paise`,
      );
      expect(bad).toBe(0);
      const multi = await count(
        db,
        `select transaction_id from item_lines l join transactions t on t.id = l.transaction_id
         where t.is_sample group by transaction_id having count(*) >= 3`,
      );
      expect(multi).toBeGreaterThanOrEqual(3);
      expect(
        await count(db, `select 1 from transactions where is_sample and occurred_at > now()`),
      ).toBe(0);
      expect(await count(db, `select 1 from shop_memory where times_seen >= 3`)).toBeGreaterThan(0);
      // Reused the user's existing Milk item rather than duplicating it.
      expect(await count(db, `select 1 from items where lower(name) = 'milk'`)).toBe(1);
    });
  });

  it("never brings back items the user archived", async () => {
    const fresh = await createTestDb();
    await createAuthUser(fresh, A);
    await asUser(fresh, A, async () => {
      await fresh.query(
        `insert into items (user_id, name, archived_at) values ($1, 'Cigarettes', now())`,
        [A],
      );
      await fresh.query(`select public.load_sample_data()`);
      const r = await fresh.query<{ archived_at: string | null }>(
        `select archived_at from items where name = 'Cigarettes'`,
      );
      expect(r.rows[0].archived_at).not.toBeNull();
    });
  });

  it("refuses to load twice", async () => {
    await asUser(db, A, async () => {
      await expect(db.query(`select public.load_sample_data()`)).rejects.toThrow(/already/);
    });
  });

  it("is only visible to its owner", async () => {
    await asUser(db, B, async () => {
      expect(await count(db, `select 1 from transactions`)).toBe(0);
    });
  });

  it("removes exactly the sample rows and keeps the user's own data", async () => {
    await asUser(db, A, async () => {
      await db.query(`select public.remove_sample_data()`);
      expect(await count(db, `select 1 from transactions where is_sample`)).toBe(0);
      expect(await count(db, `select 1 from shops where is_sample`)).toBe(0);
      expect(await count(db, `select 1 from transactions where id = $1`, [realTxn])).toBe(1);
      expect(await count(db, `select 1 from shops where display_name = 'Umbika Shahu'`)).toBe(1);
      expect(await count(db, `select 1 from items where lower(name) = 'milk'`)).toBe(1);
      expect(await count(db, `select 1 from item_lines where transaction_id = $1`, [realTxn])).toBe(
        1,
      );
      expect(await count(db, `select 1 from items where is_sample`)).toBe(0);
      // And it can be loaded again afterwards.
      await db.query(`select public.load_sample_data()`);
      expect(await count(db, `select 1 from transactions where is_sample`)).toBeGreaterThanOrEqual(
        60,
      );
    });
  });
});
