import { beforeAll, describe, expect, it } from "vitest";
import { TABLES, asAnon, asUser, createAuthUser, createTestDb, type TestDb } from "./harness";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type Ids = { category: string; item: string; shop: string; batch: string; txn: string };

/** As user A, create one row in every table and return their ids. */
async function seedA(db: TestDb): Promise<Ids> {
  return asUser(db, A, async () => {
    const one = async (sql: string, params: unknown[] = []) =>
      (await db.query<{ id: string }>(sql, params)).rows[0].id;
    const category = await one(`select id from categories where user_id = $1 limit 1`, [A]);
    const item = await one(
      `insert into items (user_id, name, category_id) values ($1, 'Milk', $2) returning id`,
      [A, category],
    );
    const shop = await one(
      `insert into shops (user_id, display_name, aliases) values ($1, 'Umbika Shahu', $2) returning id`,
      [A, ["umbika.s@okaxis"]],
    );
    const batch = await one(
      `insert into import_batches (user_id, bank, file_name, row_count, matched_count)
       values ($1, 'hdfc', 'nov.csv', 10, 7) returning id`,
      [A],
    );
    const txn = await one(
      `insert into transactions (user_id, amount_paise, direction, occurred_at, shop_id, upi_app, source, status, import_batch_id)
       values ($1, 2000, 'debit', now(), $2, 'gpay', 'manual', 'tagged', $3) returning id`,
      [A, shop, batch],
    );
    await db.query(
      `insert into item_lines (user_id, transaction_id, item_id, quantity, unit_price_paise, amount_paise)
       values ($1, $2, $3, 1, 2000, 2000)`,
      [A, txn, item],
    );
    await db.query(
      `insert into shop_memory (user_id, shop_id, item_id, times_seen, last_amount_paise, last_upi_app)
       values ($1, $2, $3, 3, 2000, 'gpay')`,
      [A, shop, item],
    );
    await db.query(
      `insert into goals (user_id, item_id, period, limit_paise) values ($1, $2, 'monthly', 100000)`,
      [A, item],
    );
    return { category, item, shop, batch, txn };
  });
}

describe("row-level security", () => {
  let db: TestDb;
  let ids: Ids;

  beforeAll(async () => {
    db = await createTestDb();
    await createAuthUser(db, A, "User A");
    await createAuthUser(db, B, "User B");
    ids = await seedA(db);
  });

  it("lets user A see their own rows in every table", async () => {
    await asUser(db, A, async () => {
      for (const t of TABLES) {
        const { rows } = await db.query(`select 1 from ${t}`);
        expect(rows.length, t).toBeGreaterThan(0);
      }
    });
  });

  it("hides every one of user A's rows from user B", async () => {
    await asUser(db, B, async () => {
      for (const t of TABLES) {
        const owner = t === "profiles" ? "id" : "user_id";
        const { rows } = await db.query(`select 1 from ${t} where ${owner} = $1`, [A]);
        expect(rows, t).toHaveLength(0);
      }
    });
  });

  it("stops user B updating or deleting user A's rows", async () => {
    await asUser(db, B, async () => {
      const upd = await db.query(`update transactions set amount_paise = 1 where id = $1`, [
        ids.txn,
      ]);
      expect(upd.affectedRows).toBe(0);
      const del = await db.query(`delete from items where id = $1`, [ids.item]);
      expect(del.affectedRows).toBe(0);
      const prof = await db.query(`update profiles set display_name = 'hacked' where id = $1`, [A]);
      expect(prof.affectedRows).toBe(0);
    });
    const { rows } = await db.query<{ amount_paise: string | number }>(
      `select amount_paise from transactions where id = $1`,
      [ids.txn],
    );
    expect(Number(rows[0].amount_paise)).toBe(2000);
  });

  it("stops user B inserting rows that belong to user A", async () => {
    await asUser(db, B, async () => {
      await expect(
        db.query(`insert into shops (user_id, display_name) values ($1, 'x')`, [A]),
      ).rejects.toThrow(/row-level security/);
    });
  });

  it("stops user B linking their rows to user A's records", async () => {
    await asUser(db, B, async () => {
      const bItem = (
        await db.query<{ id: string }>(
          `insert into items (user_id, name) values ($1, 'Chai') returning id`,
          [B],
        )
      ).rows[0].id;
      await expect(
        db.query(
          `insert into item_lines (user_id, transaction_id, item_id, amount_paise) values ($1, $2, $3, 100)`,
          [B, ids.txn, bItem],
        ),
      ).rejects.toThrow();
    });
  });

  it("rejects cross-user links even for the service role (composite foreign keys)", async () => {
    await db.exec(`set role service_role`);
    try {
      const bShop = (
        await db.query<{ id: string }>(
          `insert into shops (user_id, display_name) values ($1, 'B shop') returning id`,
          [B],
        )
      ).rows[0].id;
      await expect(
        db.query(
          `insert into shop_memory (user_id, shop_id, item_id, times_seen) values ($1, $2, $3, 1)`,
          [B, bShop, ids.item],
        ),
      ).rejects.toThrow(/foreign key/);
    } finally {
      await db.exec(`reset role`);
    }
  });

  it("shows signed-out visitors nothing", async () => {
    await asAnon(db, async () => {
      for (const t of TABLES) {
        await expect(db.query(`select 1 from ${t}`), t).rejects.toThrow(/permission denied/);
      }
    });
  });

  it("enforces money and data rules", async () => {
    await asUser(db, A, async () => {
      await expect(
        db.query(
          `insert into transactions (user_id, amount_paise, direction, occurred_at, upi_app, source, status)
           values ($1, 0, 'debit', now(), 'gpay', 'manual', 'untagged')`,
          [A],
        ),
      ).rejects.toThrow(/check/);
      await expect(
        db.query(`insert into goals (user_id, period, limit_paise) values ($1, 'monthly', 500)`, [
          A,
        ]),
      ).rejects.toThrow(/check/);
      await expect(
        db.query(`insert into items (user_id, name) values ($1, 'milk')`, [A]),
      ).rejects.toThrow(/duplicate key|unique/);
    });
  });
});
