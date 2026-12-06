/**
 * Test-only: an in-memory database with every migration in /drizzle applied, using sql.js
 * (SQLite compiled to WebAssembly). Never imported by app code.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import initSqlJs, { type Database } from "sql.js";
import { drizzle } from "drizzle-orm/sql-js";
import * as schema from "./schema";
import type { Db } from "./types";

const MIGRATIONS = join(__dirname, "..", "..", "drizzle");

let SQL: Awaited<ReturnType<typeof initSqlJs>> | undefined;

export function migrationFiles() {
  return readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

export function applyMigration(raw: Database, file: string) {
  const text = readFileSync(join(MIGRATIONS, file), "utf8");
  for (const statement of text.split("--> statement-breakpoint")) {
    const sql = statement.replace(/^\s*--.*$/gm, "").trim();
    if (sql) raw.run(sql);
  }
}

export async function createTestDb(opts: { throughMigration?: string } = {}): Promise<{ db: Db; raw: Database }> {
  SQL ??= await initSqlJs();
  const raw = new SQL.Database();
  raw.run("PRAGMA foreign_keys = ON");
  for (const file of migrationFiles()) {
    if (opts.throughMigration && file > opts.throughMigration) break;
    applyMigration(raw, file);
  }
  return { db: drizzle(raw, { schema }) as unknown as Db, raw };
}
