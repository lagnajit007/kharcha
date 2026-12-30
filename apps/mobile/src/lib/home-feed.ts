const DAY_MS = 86_400_000;
export const SMS_GAP_THRESHOLD_DAYS = 3;
export const SMS_GAP_DISMISS_DAYS = 14;
export const SMS_GAP_DISMISSED_AT_KEY = "home.smsGapDismissedAt";

export function excludeToTagFromRecent<T extends { id: number }>(
  recent: T[],
  toTag: { id: number }[],
): T[] {
  if (!toTag.length) return recent;
  const hiddenIds = new Set(toTag.map((p) => p.id));
  return recent.filter((p) => !hiddenIds.has(p.id));
}

export function shouldShowSwipeHint(sessionsSeen: number, hasSwiped: boolean): boolean {
  if (hasSwiped) return false;
  return sessionsSeen <= 3;
}

export function shouldShowSmsGapBanner(opts: {
  smsEnabled: boolean;
  smsPermissionGranted: boolean;
  manualCount: number;
  latestSmsAt: number | null;
  smsEnabledAt: number | null;
  dismissedAt: number | null;
  now: number;
}): boolean {
  if (!opts.smsEnabled || !opts.smsPermissionGranted || opts.manualCount <= 0) return false;
  if (opts.dismissedAt && opts.now - opts.dismissedAt < SMS_GAP_DISMISS_DAYS * DAY_MS) return false;
  const baseline = opts.latestSmsAt ?? opts.smsEnabledAt;
  if (!baseline || baseline <= 0) return false;
  return opts.now - baseline >= SMS_GAP_THRESHOLD_DAYS * DAY_MS;
}

export type HomeNoticeKind = "balanceGap" | "batteryTip" | "smsGap" | "backupReminder";

/** Returns all active Home notices in strict priority order for the stacked card deck. */
export function listHomeNotices(flags: {
  hasBalanceGap: boolean;
  showBatteryTip: boolean;
  showSmsGapBanner: boolean;
  showBackupReminder: boolean;
}): HomeNoticeKind[] {
  const out: HomeNoticeKind[] = [];
  if (flags.hasBalanceGap) out.push("balanceGap");
  if (flags.showBatteryTip) out.push("batteryTip");
  if (flags.showSmsGapBanner) out.push("smsGap");
  if (flags.showBackupReminder) out.push("backupReminder");
  return out;
}

/** Shows at most one calm Home notice above To-tag in strict priority order. */
export function pickHomeNotice(flags: {
  hasBalanceGap: boolean;
  showBatteryTip: boolean;
  showSmsGapBanner: boolean;
  showBackupReminder: boolean;
}): HomeNoticeKind | null {
  return listHomeNotices(flags)[0] ?? null;
}
