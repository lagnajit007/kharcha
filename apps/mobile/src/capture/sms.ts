/**
 * Bridge to the Kotlin SMS module (modules/kharcha-sms) plus back-fill. Missing on iOS, in Expo Go
 * and in tests, where every function reports "not available" instead of failing.
 */
import { PermissionsAndroid, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";
import { BETA_FEATURES } from "@/lib/features";
import { LAST_PROCESSED_ID_KEY, LAST_PROCESSED_KEY, ingestMessages, type IngestStats } from "./ingest";
import { dispatchTagPrompts } from "./tag-prompts";
import type { SmsInput } from "./parse";

type NativeSms = {
  hasPermission(): boolean;
  readSms(sinceMs: number, limit: number, sinceId?: number | null): Promise<SmsInput[]>;
  isIgnoringBatteryOptimizations(): boolean;
  openBatterySettings(): void;
  addListener(event: "onSms", listener: (e: { count: number }) => void): { remove(): void };
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeSms>("KharchaSms") : null;

export const SMS_ENABLED_KEY = "sms.enabled";
export const SMS_ENABLED_AT_KEY = "sms.enabledAt";
export const SMS_IMPORT_DAYS_KEY = "sms.importDays";
export const IMPORT_CHOICES = [30, 60, 90] as const;
const DAY_MS = 86_400_000;
const PAGE = 500;
const BATCH = 200;

/** Automatic capture is enabled in sideload builds and stripped from Play builds. */
export const smsAvailable = () => BETA_FEATURES.smsCapture && native !== null;
export const hasSmsPermission = () => (BETA_FEATURES.smsCapture ? (native?.hasPermission() ?? false) : false);
export const isSmsEnabled = (db: Db) => BETA_FEATURES.smsCapture && getSetting(db, SMS_ENABLED_KEY, "0") === "1";
export const batteryRestricted = () => (native ? !native.isIgnoringBatteryOptimizations() : false);
export const openBatterySettings = () => native?.openBatterySettings();
export const onNewSms = (listener: () => void) => native?.addListener("onSms", listener) ?? { remove() {} };

/** Asks for both SMS permissions (B1). Returns whether they were granted; denying is fine (edge 12). */
export async function requestSmsPermission(): Promise<boolean> {
  if (!BETA_FEATURES.smsCapture || !native) return false;
  const result = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  ]);
  return Object.values(result).every((r) => r === PermissionsAndroid.RESULTS.GRANTED);
}

/** Where back-fill starts: after the last processed SMS + tie-breaking ID, or the chosen import range on first run. */
export function backfillCursor(db: Db, now = Date.now()) {
  const last = Number(getSetting(db, LAST_PROCESSED_KEY, "0"));
  if (last > 0) {
    const lastId = Number(getSetting(db, LAST_PROCESSED_ID_KEY, "-1"));
    return { sinceMs: last, sinceId: lastId >= 0 ? lastId : null };
  }
  const days = Number(getSetting(db, SMS_IMPORT_DAYS_KEY, "90"));
  return { sinceMs: now - days * DAY_MS, sinceId: null };
}

export function backfillStart(db: Db, now = Date.now()) {
  return backfillCursor(db, now).sinceMs;
}

/**
 * Reads the SMS inbox from `sinceMs` (with optional `_id` tie-breaker) in pages and ingests in batches (B2, edge 11).
 */
export async function backfill(
  run: <T>(fn: (db: Db) => T) => T,
  sinceMs: number,
  onProgress?: (done: number) => void,
  initialSinceId: number | null = null,
): Promise<IngestStats> {
  const total: IngestStats = { seen: 0, duplicates: 0, created: 0, merged: 0, ignored: 0, unrecognised: 0 };
  if (!native || !native.hasPermission()) return total;
  const createdIds: number[] = [];
  let since = sinceMs;
  let sinceId: number | null = initialSinceId;
  for (;;) {
    const page = await native.readSms(since, PAGE, sinceId);
    for (let i = 0; i < page.length; i += BATCH) {
      const stats = run((db) =>
        ingestMessages(db, page.slice(i, i + BATCH), { onCreated: (id) => createdIds.push(id) }),
      );
      for (const k of Object.keys(total) as (keyof IngestStats)[]) total[k] += stats[k];
      onProgress?.(total.seen);
    }
    if (page.length < PAGE) break;
    const tail = page[page.length - 1];
    since = tail.receivedAt;
    sinceId = tail.id ?? null;
  }
  if (createdIds.length > 0 && createdIds.length <= 3) {
    run((db) => dispatchTagPrompts(db, createdIds));
  }
  return total;
}

export function setSmsEnabled(db: Db, on: boolean, importDays?: number, now = Date.now()) {
  const enabled = on && BETA_FEATURES.smsCapture;
  setSetting(db, SMS_ENABLED_KEY, enabled ? "1" : "0");
  if (enabled && !getSetting(db, SMS_ENABLED_AT_KEY, "")) {
    setSetting(db, SMS_ENABLED_AT_KEY, String(now));
  }
  if (!enabled) {
    setSetting(db, SMS_ENABLED_AT_KEY, "");
  }
  if (importDays) setSetting(db, SMS_IMPORT_DAYS_KEY, String(importDays));
}
