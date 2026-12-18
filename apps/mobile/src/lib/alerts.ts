import type { Db } from "@/db/types";
import { countToTag, getSetting, listGoalsWithProgress, monthlyRecap, setSetting } from "@/db/repo";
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
const DAILY_SUMMARY_HOUR_IST = 20;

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

export function collectAllAlerts(db: Db, now = Date.now()): LocalAlert[] {
  const out = [...collectGoalAlerts(db, now)];
  const daily = collectDailySummaryAlert(db, now);
  if (daily) out.push(daily);
  const recap = collectMonthlyRecapAlert(db, now);
  if (recap) out.push(recap);
  return out;
}
