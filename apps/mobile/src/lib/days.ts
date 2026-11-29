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
