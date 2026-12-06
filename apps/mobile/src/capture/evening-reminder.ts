import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";
import { isQuietHour } from "@/lib/prompts";
import { readPromptSettings } from "./tag-prompts";

export const EVENING_REMINDER_ENABLED_KEY = "prompts.eveningEnabled";
export const EVENING_REMINDER_HOUR_KEY = "prompts.eveningHour";
export const EVENING_REMINDER_MINUTE_KEY = "prompts.eveningMinute";

export type EveningReminderSettings = {
  enabled: boolean;
  hour: number;
  minute: number;
};

export const EVENING_TIME_CHOICES: { label: string; hour: number; minute: number }[] = [
  { label: "7:00 PM", hour: 19, minute: 0 },
  { label: "8:00 PM", hour: 20, minute: 0 },
  { label: "9:00 PM", hour: 21, minute: 0 },
  { label: "9:30 PM", hour: 21, minute: 30 },
  { label: "10:00 PM", hour: 22, minute: 0 },
];

type NativeEveningReminder = {
  scheduleEveningReminder?: (
    enabled: boolean,
    hour: number,
    minute: number,
    quietStart: number,
    quietEnd: number,
  ) => void;
};

const native =
  Platform.OS === "android" ? requireOptionalNativeModule<NativeEveningReminder>("KharchaSms") : null;

export function readEveningReminderSettings(db: Db): EveningReminderSettings {
  const enabled = getSetting(db, EVENING_REMINDER_ENABLED_KEY, "0") === "1";
  const rawHour = Number(getSetting(db, EVENING_REMINDER_HOUR_KEY, "20"));
  const rawMin = Number(getSetting(db, EVENING_REMINDER_MINUTE_KEY, "0"));
  return {
    enabled,
    hour: Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : 20,
    minute: Number.isInteger(rawMin) && rawMin >= 0 && rawMin <= 59 ? rawMin : 0,
  };
}

export function isEveningTimeInQuietHours(
  hour: number,
  quietStartHour: number,
  quietEndHour: number,
): boolean {
  const probeUtc = Date.UTC(2026, 0, 1, hour, 0, 0) - 330 * 60 * 1000;
  return isQuietHour(probeUtc, quietStartHour, quietEndHour);
}

export function syncEveningReminder(db: Db): EveningReminderSettings {
  const reminder = readEveningReminderSettings(db);
  const prompts = readPromptSettings(db);
  native?.scheduleEveningReminder?.(
    reminder.enabled,
    reminder.hour,
    reminder.minute,
    prompts.quietStartHour,
    prompts.quietEndHour,
  );
  return reminder;
}

export function writeEveningReminderSettings(
  db: Db,
  patch: Partial<EveningReminderSettings>,
): EveningReminderSettings {
  const prev = readEveningReminderSettings(db);
  const next: EveningReminderSettings = {
    enabled: patch.enabled ?? prev.enabled,
    hour: patch.hour ?? prev.hour,
    minute: patch.minute ?? prev.minute,
  };
  setSetting(db, EVENING_REMINDER_ENABLED_KEY, next.enabled ? "1" : "0");
  setSetting(db, EVENING_REMINDER_HOUR_KEY, String(next.hour));
  setSetting(db, EVENING_REMINDER_MINUTE_KEY, String(next.minute));
  return syncEveningReminder(db);
}
