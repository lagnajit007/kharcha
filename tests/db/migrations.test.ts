import { beforeAll, describe, expect, it } from "vitest";
import { TABLES, createAuthUser, createTestDb, migrationFiles, type TestDb } from "./harness";

const USER = "11111111-1111-4111-8111-111111111111";

describe("migrations", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await createTestDb();
  });

  it("apply cleanly to an empty database", () => {
    expect(migrationFiles().length).toBeGreaterThan(0);
  });

  it("create every table from the PRD data model", async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public'`,
    );
    expect(rows.map((r) => r.tablename).sort()).toEqual([...TABLES].sort());
  });

  it("enable row-level security on every public table", async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(rows.filter((r) => !r.relrowsecurity)).toEqual([]);
    expect(rows).toHaveLength(TABLES.length);
  });

  it("store every money column as integer paise", async () => {
    const { rows } = await db.query<{ table_name: string; column_name: string; data_type: string }>(
      `select table_name, column_name, data_type from information_schema.columns
       where table_schema = 'public' and column_name like '%paise%'`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(5);
    expect(rows.filter((r) => r.data_type !== "bigint")).toEqual([]);
    const { rows: floats } = await db.query(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public' and data_type in ('real', 'double precision', 'money')`,
    );
    expect(floats).toEqual([]);
  });

  it("give a new user a profile and the default categories", async () => {
    await createAuthUser(db, USER, "Asha");
    const profile = await db.query<{ display_name: string; onboarded_at: string | null }>(
      `select display_name, onboarded_at from profiles where id = $1`,
      [USER],
    );
    expect(profile.rows).toEqual([{ display_name: "Asha", onboarded_at: null }]);

    const cats = await db.query<{ name: string }>(
      `select name from categories where user_id = $1 order by name`,
      [USER],
    );
    expect(cats.rows.map((r) => r.name)).toEqual([
      "Bills & recharge",
      "Entertainment",
      "Food & drinks",
      "Groceries",
      "Habits",
      "Health",
      "Housing",
      "Other",
      "Shopping",
      "Transport",
    ]);
  });
});
