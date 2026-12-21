import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import migrations from "../../drizzle/migrations";
import * as schema from "./schema";
import { getSetting, refreshSearch, seedStarter, setSetting } from "./repo";
import { reconcileMerchants } from "../merchants/resolver";
import type { Db } from "./types";

const DB_NAME = "kharcha.db";
const KEY_NAME = "kharcha.db.key";

/** The database could not be opened with encryption; the app refuses to run unencrypted (CLAUDE.md). */
export class EncryptionUnavailableError extends Error {}
/** A database exists but its key is gone (e.g. app data partly cleared); it can't be read. */
export class KeyMismatchError extends Error {}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** 256-bit random key, created once and kept only in the Android Keystore-backed secure store (A2). */
async function getOrCreateKey(existingOnly: boolean) {
  const existing = await SecureStore.getItemAsync(KEY_NAME);
  if (existing) return existing;
  // Background work must never make a new key: that would orphan the existing database.
  if (existingOnly) throw new KeyMismatchError("No database key yet");
  const key = toHex(await Crypto.getRandomBytesAsync(32));
  await SecureStore.setItemAsync(KEY_NAME, key, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return key;
}

export async function openDatabase(opts: { existingOnly?: boolean } = {}): Promise<{ db: Db; sqlite: SQLiteDatabase }> {
  const key = await getOrCreateKey(opts.existingOnly ?? false);
  const sqlite = openDatabaseSync(DB_NAME, { enableChangeListener: true });

  try {
    // Must run before anything else touches the file. Raw-key form: no passphrase derivation needed.
    sqlite.execSync(`PRAGMA key = "x'${key}'"`);
    const cipher = sqlite.getFirstSync<{ cipher_version?: string }>("PRAGMA cipher_version");
    if (!cipher?.cipher_version) {
      throw new EncryptionUnavailableError("SQLCipher is not available in this build");
    }
    try {
      // Fails with "file is not a database" if the key doesn't match an existing file.
      sqlite.getFirstSync("select count(*) from sqlite_master");
    } catch {
      throw new KeyMismatchError("The database can't be unlocked with this device's key");
    }
    sqlite.execSync("PRAGMA foreign_keys = ON");

    const db = drizzle(sqlite, { schema }) as unknown as Db;
    await migrate(db as never, migrations);
    seedStarter(db);
    if (getSetting(db, "merchants.engine.v2", "0") !== "1") {
      reconcileMerchants(db);
      setSetting(db, "merchants.engine.v2", "1");
    }
    if (getSetting(db, "search.fts.v2", "0") !== "1") {
      const ids = db
        .select({ id: schema.payment.id })
        .from(schema.payment)
        .all()
        .map((r) => r.id);
      if (ids.length) refreshSearch(db, ids);
      setSetting(db, "search.fts.v2", "1");
    }
    return { db, sqlite };
  } catch (error) {
    // Release the failed connection before the user retries startup.
    sqlite.closeSync();
    throw error;
  }
}
