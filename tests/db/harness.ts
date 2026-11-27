import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const migrationsDir = join(__dirname, "..", "..", "supabase", "migrations");

/**
 * Minimal stand-in for what Supabase provides before our migrations run:
 * the auth schema (users table + auth.uid()), the API roles, and the default
 * grants Supabase gives those roles on public tables.
 */
const supabaseBaseline = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

/** Every public table in the PRD data model (§8). */
export const TABLES = [
  "profiles",
  "categories",
  "items",
  "shops",
  "import_batches",
  "transactions",
  "item_lines",
  "shop_memory",
  "goals",
];

export function migrationFiles() {
  return readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

/** Fresh in-memory database with every migration applied, in order. */
export async function createTestDb() {
  const db = new PGlite();
  await db.exec(supabaseBaseline);
  for (const file of migrationFiles()) {
    try {
      await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
    } catch (e) {
      throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
    }
  }
  return db;
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;

/** Simulates Supabase creating a user on Google sign-in (fires our trigger). */
export async function createAuthUser(db: TestDb, id: string, name = "Test User") {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    `${id.slice(0, 8)}@example.test`,
    JSON.stringify({ full_name: name }),
  ]);
}

/** Runs fn as a signed-in user (role authenticated, JWT sub = userId), then resets. */
export async function asUser<T>(db: TestDb, userId: string, fn: () => Promise<T>) {
  await db.exec(`set role authenticated`);
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: userId, role: "authenticated" }),
  ]);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`);
  }
}

export async function asAnon<T>(db: TestDb, fn: () => Promise<T>) {
  await db.exec(`set role anon`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role`);
  }
}
