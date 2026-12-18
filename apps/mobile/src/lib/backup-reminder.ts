import { isQuietHour } from "./prompts";

export const BACKUP_FIRST_WEEK_DAYS = 7;
export const BACKUP_REMINDER_AFTER_DAYS = 14;
export const BACKUP_REMINDER_COOLDOWN_DAYS = 7;
export const BACKUP_DISMISS_COOLDOWN_DAYS = 14;
const DAY_MS = 86_400_000;

export const BACKUP_REMINDER_DISMISSED_AT_KEY = "backup.reminderDismissedAt";
export const BACKUP_REMINDED_AT_KEY = "backup.remindedAt";

/**
 * Pure Spec 07/08 backup nudge check:
 * - Never reminds if 0 payments or user dismissed within 14 days
 * - First offers after week 1 if no backup exists, then after 14 days without backup
 * - Caps at max 1 reminder per 7 days and respects quiet hours
 */
export function shouldShowBackupReminder({
  now,
  paymentCount,
  firstPaymentAt,
  lastBackupAt,
  lastRemindedAt,
  dismissedAt,
  quietStartHour,
  quietEndHour,
}: {
  now: number;
  paymentCount: number;
  firstPaymentAt: number;
  lastBackupAt: number;
  lastRemindedAt: number;
  dismissedAt: number;
  quietStartHour: number;
  quietEndHour: number;
}): boolean {
  if (paymentCount <= 0 || firstPaymentAt <= 0) return false;
  if (isQuietHour(now, quietStartHour, quietEndHour)) return false;
  if (dismissedAt > 0 && now - dismissedAt < BACKUP_DISMISS_COOLDOWN_DAYS * DAY_MS) return false;
  if (lastRemindedAt > 0 && now - lastRemindedAt < BACKUP_REMINDER_COOLDOWN_DAYS * DAY_MS) return false;

  if (lastBackupAt <= 0) {
    return now - firstPaymentAt >= BACKUP_FIRST_WEEK_DAYS * DAY_MS;
  }
  return now - lastBackupAt >= BACKUP_REMINDER_AFTER_DAYS * DAY_MS;
}
