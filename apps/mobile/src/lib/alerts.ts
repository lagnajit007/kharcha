import type { Db } from "@/db/types";
import {
  countPayments,
  countToTag,
  getSetting,
  getSmsGapSignals,
  listGoalsWithProgress,
  listPayments,
  monthlyRecap,
  monthSummary,
  setSetting,
} from "@/db/repo";
import { istDayKey, monthName } from "./days";
import { formatINR } from "./money";
import {
  PROMPT_LOCK_DETAILS_KEY,
  PROMPT_MODE_KEY,
  PROMPT_QUIET_END_KEY,
  PROMPT_QUIET_START_KEY,
  isQuietHour,
  istHour,
} from "./prompts";

export type LocalAlert = {
  id: number;
  channelKey: "alerts" | "daily";
  title: string;
  body: string;
  deepLink: string;
};

const GOAL_ID_BASE = 1_000_000;
const DAILY_SUMMARY_ID = 2_000_001;
const RECAP_ALERT_ID = 2_000_002;
const BUDGET_ALERT_ID = 2_000_003;
const LARGE_PAYMENT_ID_BASE = 3_000_000;
const BACKUP_HEALTH_ID = 2_000_004;
const SMS_HEALTH_ID = 2_000_005;
const DAILY_SUMMARY_HOUR_IST = 20;
const SEVEN_DAYS_MS = 7 * 86_400_000;
const FOURTEEN_DAYS_MS = 14 * 86_400_000;

export const BUDGET_MONTHLY_PAISE_KEY = "alert.budget.monthlyPaise";
export const LARGE_PAYMENT_PAISE_KEY = "alert.largePayment.paise";
export const HEALTH_ALERTS_ENABLED_KEY = "alert.health.enabled";

export const istMonthKey = (ms: number) => istDayKey(ms).slice(0, 7);

/** Evaluates habit goal 80% & 100% thresholds (E3). Each threshold fires at most once per goal per month. */
export function collectGoalAlerts(db: Db, now = Date.now()): LocalAlert[] {
  const monthKey = istMonthKey(now);
  const lockEnabled = getSetting(db, "lock.enabled", "0") === "1";
  const showDetails = getSetting(db, PROMPT_LOCK_DETAILS_KEY, "0") === "1";
  const hideAmounts = lockEnabled && !showDetails;

  const out: LocalAlert[] = [];
  for (const g of listGoalsWithProgress(db, now)) {
    const countMode = !g.limitPaise && !!g.limitCount;
    const limit = countMode ? (g.limitCount ?? 0) : (g.limitPaise ?? 0);
    if (limit <= 0) continue;
    const spent = countMode ? g.count : g.spentPaise;
    const ratio = spent / limit;
    if (ratio < 0.8) continue;

    const pct = Math.round(ratio * 100);
    const k100 = `alert.goal.${g.id}.${monthKey}.100`;
    const k80 = `alert.goal.${g.id}.${monthKey}.80`;
    const deepLink = g.itemId ? `kharcha://item/${g.itemId}` : "kharcha://items";
    const detail = hideAmounts
      ? `Reached ${pct}% of your monthly goal`
      : countMode
        ? `${g.count} of ${limit} times this month`
        : `${formatINR(g.spentPaise)} of ${formatINR(limit)} (${pct}%)`;

    if (ratio >= 1 && getSetting(db, k100, "") !== "1") {
      setSetting(db, k100, "1");
      setSetting(db, k80, "1");
      out.push({
        id: GOAL_ID_BASE + g.id,
        channelKey: "alerts",
        title: `${g.name} limit reached`,
        body: detail,
        deepLink,
      });
    } else if (ratio >= 0.8 && getSetting(db, k80, "") !== "1") {
      setSetting(db, k80, "1");
      out.push({
        id: GOAL_ID_BASE + g.id,
        channelKey: "alerts",
        title: `Close to ${g.name} limit`,
        body: detail,
        deepLink,
      });
    }
  }
  return out;
}

/** Evaluates once-a-day tag summary notification (C7) after 8 PM IST outside quiet hours. */
export function collectDailySummaryAlert(db: Db, now = Date.now()): LocalAlert | null {
  if (getSetting(db, PROMPT_MODE_KEY, "every") !== "daily") return null;
  const qStart = Number(getSetting(db, PROMPT_QUIET_START_KEY, "22"));
  const qEnd = Number(getSetting(db, PROMPT_QUIET_END_KEY, "8"));
  if (isQuietHour(now, qStart, qEnd)) return null;
  if (istHour(now) < DAILY_SUMMARY_HOUR_IST) return null;

  const today = istDayKey(now);
  if (getSetting(db, "alert.daily.lastDay", "") === today) return null;

  const pending = countToTag(db);
  if (pending <= 0) return null;

  setSetting(db, "alert.daily.lastDay", today);
  return {
    id: DAILY_SUMMARY_ID,
    channelKey: "daily",
    title: `${pending} ${pending === 1 ? "payment" : "payments"} to tag`,
    body: "Open Kharcha to sort what your payments bought",
    deepLink: "kharcha://",
  };
}

/** Evaluates the 1st-of-month recap notification (E4), firing at most once per IST month. */
export function collectMonthlyRecapAlert(db: Db, now = Date.now()): LocalAlert | null {
  const day = istDayKey(now);
  if (!day.endsWith("-01")) return null;
  const curMonth = day.slice(0, 7);
  if (getSetting(db, "alert.recap.lastMonth", "") === curMonth) return null;

  const prev = monthlyRecap(db, -1, now);
  if (prev.paymentCount <= 0) return null;

  const lockEnabled = getSetting(db, "lock.enabled", "0") === "1";
  const showDetails = getSetting(db, PROMPT_LOCK_DETAILS_KEY, "0") === "1";
  const prevMonth = monthName(now, -1);

  setSetting(db, "alert.recap.lastMonth", curMonth);
  return {
    id: RECAP_ALERT_ID,
    channelKey: "alerts",
    title: `Your ${prevMonth} recap is ready`,
    body:
      lockEnabled && !showDetails
        ? "Open Kharcha to see your top items and changes"
        : `${formatINR(prev.totalPaise)} spent across ${prev.paymentCount} payments`,
    deepLink: "kharcha://recap?period=previous",
  };
}

/** Evaluates optional monthly spend budget 80% / 100% warnings. Off by default (0). */
export function collectMonthlyBudgetAlert(db: Db, now = Date.now()): LocalAlert | null {
  const limitPaise = Number(getSetting(db, BUDGET_MONTHLY_PAISE_KEY, "0"));
  if (!Number.isFinite(limitPaise) || limitPaise <= 0) return null;
  const qStart = Number(getSetting(db, PROMPT_QUIET_START_KEY, "22"));
  const qEnd = Number(getSetting(db, PROMPT_QUIET_END_KEY, "8"));
  if (isQuietHour(now, qStart, qEnd)) return null;

  const spent = monthSummary(db, now, 0, 0).thisMonthPaise;
  const ratio = spent / limitPaise;
  if (ratio < 0.8) return null;

  const monthKey = istMonthKey(now);
  const k80 = `alert.budget.${monthKey}.80`;
  const k100 = `alert.budget.${monthKey}.100`;
  const lockEnabled = getSetting(db, "lock.enabled", "0") === "1";
  const showDetails = getSetting(db, PROMPT_LOCK_DETAILS_KEY, "0") === "1";
  const pct = Math.round(ratio * 100);
  const body =
    lockEnabled && !showDetails
      ? `Reached ${pct}% of your monthly budget`
      : `${formatINR(spent)} of ${formatINR(limitPaise)} (${pct}%)`;

  if (ratio >= 1 && getSetting(db, k100, "") !== "1") {
    setSetting(db, k100, "1");
    setSetting(db, k80, "1");
    return {
      id: BUDGET_ALERT_ID,
      channelKey: "alerts",
      title: "Monthly budget reached",
      body,
      deepLink: "kharcha://recap?period=selected",
    };
  }
  if (ratio >= 0.8 && getSetting(db, k80, "") !== "1") {
    setSetting(db, k80, "1");
    return {
      id: BUDGET_ALERT_ID,
      channelKey: "alerts",
      title: "Close to monthly budget",
      body,
      deepLink: "kharcha://recap?period=selected",
    };
  }
  return null;
}

/** Evaluates optional large single-payment warnings. Off by default (0). */
export function collectRecentLargePaymentAlerts(db: Db, now = Date.now()): LocalAlert[] {
  const thresholdPaise = Number(getSetting(db, LARGE_PAYMENT_PAISE_KEY, "0"));
  if (!Number.isFinite(thresholdPaise) || thresholdPaise <= 0) return [];
  const qStart = Number(getSetting(db, PROMPT_QUIET_START_KEY, "22"));
  const qEnd = Number(getSetting(db, PROMPT_QUIET_END_KEY, "8"));
  if (isQuietHour(now, qStart, qEnd)) return [];

  const lockEnabled = getSetting(db, "lock.enabled", "0") === "1";
  const showDetails = getSetting(db, PROMPT_LOCK_DETAILS_KEY, "0") === "1";
  const hideAmounts = lockEnabled && !showDetails;

  const recent = listPayments(db, { from: now - 86_400_000, to: now + 60_000 }, 20);
  const out: LocalAlert[] = [];
  for (const p of recent) {
    if (p.direction !== "debit" || p.kind !== "spend" || p.amountPaise < thresholdPaise) continue;
    const key = `alert.large.${p.id}`;
    if (getSetting(db, key, "") === "1") continue;
    setSetting(db, key, "1");
    out.push({
      id: LARGE_PAYMENT_ID_BASE + p.id,
      channelKey: "alerts",
      title: hideAmounts ? "Large payment recorded" : `Large payment: ${formatINR(p.amountPaise)}`,
      body: hideAmounts ? "Open Kharcha to review" : p.shopName ?? "Tap to review this payment",
      deepLink: "kharcha://",
    });
  }
  return out;
}

/** Quiet weekly health nudges for overdue encrypted backup or stalled SMS capture. */
export function collectHealthAlerts(db: Db, now = Date.now()): LocalAlert[] {
  if (getSetting(db, HEALTH_ALERTS_ENABLED_KEY, "1") !== "1") return [];
  const qStart = Number(getSetting(db, PROMPT_QUIET_START_KEY, "22"));
  const qEnd = Number(getSetting(db, PROMPT_QUIET_END_KEY, "8"));
  if (isQuietHour(now, qStart, qEnd)) return [];

  const out: LocalAlert[] = [];
  const paymentCount = countPayments(db);
  const lastBackupAt = Number(getSetting(db, "backup.lastAt", "0"));
  const firstActivityAt = Number(getSetting(db, "backup.firstActivityAt", "0"));
  const lastBackupAlertAt = Number(getSetting(db, "alert.health.backupLastAt", "0"));
  const backupStale =
    paymentCount >= 5 &&
    (lastBackupAt > 0 ? now - lastBackupAt >= FOURTEEN_DAYS_MS : firstActivityAt > 0 && now - firstActivityAt >= FOURTEEN_DAYS_MS);
  if (backupStale && now - lastBackupAlertAt >= SEVEN_DAYS_MS) {
    setSetting(db, "alert.health.backupLastAt", String(now));
    out.push({
      id: BACKUP_HEALTH_ID,
      channelKey: "daily",
      title: lastBackupAt > 0 ? "Time for a fresh backup" : "No encrypted backup yet",
      body: "Save a local encrypted copy so your history stays safe",
      deepLink: "kharcha://backup",
    });
  }

  const smsEnabled = getSetting(db, "capture.smsEnabled", "0") === "1";
  const lastSmsAlertAt = Number(getSetting(db, "alert.health.smsLastAt", "0"));
  if (smsEnabled && now - lastSmsAlertAt >= SEVEN_DAYS_MS) {
    const gap = getSmsGapSignals(db);
    if (gap.latestSmsAt != null && gap.latestSmsAt > 0 && now - gap.latestSmsAt >= SEVEN_DAYS_MS && gap.manualCount > 0) {
      setSetting(db, "alert.health.smsLastAt", String(now));
      out.push({
        id: SMS_HEALTH_ID,
        channelKey: "daily",
        title: "No bank SMS captured lately",
        body: "Open Capture settings to check permissions or battery optimization",
        deepLink: "kharcha://capture",
      });
    }
  }
  return out;
}

export function collectAllAlerts(db: Db, now = Date.now()): LocalAlert[] {
  const out = [...collectGoalAlerts(db, now)];
  const budget = collectMonthlyBudgetAlert(db, now);
  if (budget) out.push(budget);
  out.push(...collectRecentLargePaymentAlerts(db, now));
  const daily = collectDailySummaryAlert(db, now);
  if (daily) out.push(daily);
  const recap = collectMonthlyRecapAlert(db, now);
  if (recap) out.push(recap);
  out.push(...collectHealthAlerts(db, now));
  return out;
}
