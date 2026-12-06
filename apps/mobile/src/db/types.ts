import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import type * as schema from "./schema";

/**
 * Any synchronous Drizzle SQLite database with our schema: expo-sqlite (SQLCipher) on the phone,
 * sql.js in tests. Repositories take this so the same code runs in both.
 */
export type Db = BaseSQLiteDatabase<"sync", any, typeof schema>;
