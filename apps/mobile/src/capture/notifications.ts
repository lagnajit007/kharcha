/**
 * Bridge to the Kotlin NotificationListenerService inside `modules/kharcha-sms` (PRD B4).
 * Safe no-op in tests, Expo Go, or builds where notification access is not yet compiled.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";
import { ingestNotifications, type IngestStats } from "./ingest";
import { dispatchTagPrompts } from "./tag-prompts";
import type { NotificationInput } from "./parse/notification";

type NativeNotifications = {
  hasNotificationAccess?: () => boolean;
  openNotificationSettings?: () => void;
  drainNotifications?: () => Promise<NotificationInput[]>;
  addListener(event: "onNotification", listener: () => void): { remove(): void };
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeNotifications>("KharchaSms") : null;

export const NOTIFICATIONS_ENABLED_KEY = "notifications.enabled";

export const notificationCaptureAvailable = () =>
  typeof native?.hasNotificationAccess === "function" && typeof native?.drainNotifications === "function";

export const hasNotificationAccess = () =>
  typeof native?.hasNotificationAccess === "function" ? native.hasNotificationAccess() : false;

export const openNotificationSettings = () => native?.openNotificationSettings?.();

export const isNotificationsEnabled = (db: Db) => getSetting(db, NOTIFICATIONS_ENABLED_KEY, "0") === "1";

export function setNotificationsEnabled(db: Db, on: boolean) {
  setSetting(db, NOTIFICATIONS_ENABLED_KEY, on ? "1" : "0");
}

export const onNewNotification = (listener: () => void) =>
  notificationCaptureAvailable() && native ? native.addListener("onNotification", listener) : { remove() {} };

export async function drainPendingNotifications(run: <T>(fn: (db: Db) => T) => T): Promise<IngestStats> {
  const empty: IngestStats = { seen: 0, duplicates: 0, created: 0, merged: 0, ignored: 0, unrecognised: 0 };
  if (!notificationCaptureAvailable() || !hasNotificationAccess() || !native?.drainNotifications) return empty;
  const queued = await native.drainNotifications();
  if (!queued.length) return empty;
  return run((db) => {
    const createdIds: number[] = [];
    const stats = ingestNotifications(db, queued, { onCreated: (id) => createdIds.push(id) });
    if (createdIds.length > 0 && createdIds.length <= 6) dispatchTagPrompts(db, createdIds);
    return stats;
  });
}
