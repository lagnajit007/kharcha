/** Dates in India time. IST is a fixed +05:30 with no daylight saving. Times are Unix ms. */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 86_400_000;

/** YYYY-MM-DD of the moment in India. */
export function istDayKey(ms: number) {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Start (inclusive) and end (exclusive) of an IST calendar month; offset -1 = last month. */
export function monthRange(now: number, offset = 0) {
  const [y, m] = istDayKey(now).split("-").map(Number);
  return {
    from: Date.UTC(y, m - 1 + offset, 1) - IST_OFFSET_MS,
    to: Date.UTC(y, m + offset, 1) - IST_OFFSET_MS,
  };
}

/** Use the actual read time for spending totals so a stale display clock cannot exclude a just-saved payment. */
export function summaryAsOf(cachedNow: number, observedNow = Date.now()) {
  return Math.max(cachedNow, observedNow);
}

export function monthOffsetForTimestamp(now: number, timestamp: number): number {
  const [nowYear, nowMonth] = istDayKey(now).split("-").map(Number);
  const [targetYear, targetMonth] = istDayKey(timestamp).split("-").map(Number);
  return (targetYear - nowYear) * 12 + targetMonth - nowMonth;
}

export function monthAtOffset(now: number, offset: number): { year: number; month: number } {
  const [year, month] = istDayKey(now).split("-").map(Number);
  const index = year * 12 + month - 1 + offset;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 + 1 };
}

export function monthOffsetForYearMonth(now: number, year: number, month: number): number {
  const [nowYear, nowMonth] = istDayKey(now).split("-").map(Number);
  return (year - nowYear) * 12 + month - nowMonth;
}

/** Exclusive end of a prior month at the same IST day and time as `now`, clamped for short months. */
export function comparableMonthEnd(now: number, offset: number): number {
  const current = monthRange(now, 0);
  const target = monthRange(now, offset);
  const currentDay = Math.floor((now - current.from) / DAY_MS);
  const targetDays = Math.round((target.to - target.from) / DAY_MS);
  const targetDay = Math.min(currentDay, targetDays - 1);
  const timeOfDay = now - (current.from + currentDay * DAY_MS);
  return target.from + targetDay * DAY_MS + timeOfDay + 1;
}

export type DatePreset = "all" | "this_month" | "last_month" | "last_7d" | "last_30d";

export const DATE_PRESETS: { id: DatePreset; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "last_7d", label: "Last 7 days" },
  { id: "last_30d", label: "Last 30 days" },
];

/** Inclusive `from` and exclusive `to` bounds in Unix ms for a date preset in IST. */
export function datePresetRange(preset: DatePreset, now: number): { from?: number; to?: number } {
  if (preset === "all") return {};
  if (preset === "this_month") return monthRange(now, 0);
  if (preset === "last_month") return monthRange(now, -1);
  const [y, m, d] = istDayKey(now).split("-").map(Number);
  const todayStart = Date.UTC(y, m - 1, d) - IST_OFFSET_MS;
  const days = preset === "last_7d" ? 6 : 29;
  return { from: todayStart - days * DAY_MS, to: todayStart + DAY_MS };
}

const dayFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" });

export function dayLabel(key: string, now: number) {
  if (key === istDayKey(now)) return "Today";
  if (key === istDayKey(now - DAY_MS)) return "Yesterday";
  return dayFormat.format(new Date(`${key}T00:00:00Z`));
}

export const formatTime = (ms: number) => timeFormat.format(new Date(ms));

export function monthName(now: number, offset = 0) {
  const [y, m] = istDayKey(now).split("-").map(Number);
  return monthFormat.format(new Date(Date.UTC(y, m - 1 + offset, 15)));
}

/** A small allowance for clock drift; anything later is treated as a future-dated mistake (edge case 25). */
export const FUTURE_TOLERANCE_MS = 5 * 60_000;
export const isFuture = (ms: number, now: number) => ms > now + FUTURE_TOLERANCE_MS;

export type DayGroup<T> = { key: string; label: string; items: T[] };

/** Newest day first, newest first within a day. */
export function groupByDay<T extends { occurredAt: number }>(rows: T[], now: number): DayGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const r of [...rows].sort((a, b) => b.occurredAt - a.occurredAt)) {
    const key = istDayKey(r.occurredAt);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups].map(([key, items]) => ({ key, label: dayLabel(key, now), items }));
}

export function isRecapWindow(now: number) {
  return Number(istDayKey(now).slice(-2)) <= 7;
}

export function recapOffset(now: number, period: string | undefined, selected: number) {
  if (period === "selected") return selected;
  return period === "previous" || isRecapWindow(now) ? -1 : 0;
}

/** Count calendar days including today, even on days with no payments. */
export function recapDays(now: number, offset: number) {
  const { from, to } = monthRange(now, offset);
  return offset === 0 ? Math.floor((now - from) / DAY_MS) + 1 : (to - from) / DAY_MS;
}

/** Last seven elapsed IST dates, clipped to the selected month. */
export function recapWeek(now: number, offset: number) {
  const {from, to} = monthRange(now, offset);
  const end = offset === 0 ? Math.min(now + 1, to) : to;
  const days = recapDays(now, offset);
  const length = Math.min(7, days);
  const start = from + (days - length) * DAY_MS;
  const dates = Array.from({length}, (_, i) => {
    const time = start + i * DAY_MS;
    const key = istDayKey(time);
    const weekday = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][new Date(time + IST_OFFSET_MS).getUTCDay()];
    return {key, weekday, day: Number(key.slice(-2))};
  });
  return {from:start, to:end, dates};
}

/**
 * Returns the latest 7 elapsed days of the month; if all of them are ₹0 while an earlier day
 * in the same month has spending, shifts to the 7-day window ending on the latest active day.
 */
export function activeRecapWeek(now: number, offset: number, totals: Record<string, number>) {
  const base = recapWeek(now, offset);
  if (base.dates.some((d) => (totals[d.key] ?? 0) > 0)) {
    return { ...base, isFallback: false };
  }
  const { from } = monthRange(now, offset);
  const days = recapDays(now, offset);
  let lastActiveIdx = -1;
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = istDayKey(from + i * DAY_MS);
    if ((totals[key] ?? 0) > 0) {
      lastActiveIdx = i;
      break;
    }
  }
  if (lastActiveIdx < 0) return { ...base, isFallback: false };
  const endIdx = lastActiveIdx;
  const startIdx = Math.max(0, endIdx - 6);
  const dates = Array.from({ length: endIdx - startIdx + 1 }, (_, i) => {
    const time = from + (startIdx + i) * DAY_MS;
    const key = istDayKey(time);
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(time + IST_OFFSET_MS).getUTCDay()];
    return { key, weekday, day: Number(key.slice(-2)) };
  });
  return {
    from: from + startIdx * DAY_MS,
    to: from + (endIdx + 1) * DAY_MS,
    dates,
    isFallback: true,
  };
}
