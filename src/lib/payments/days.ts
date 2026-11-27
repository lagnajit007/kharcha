import { isSpend, type Payment } from "./types";

/** India has one time zone and no DST, so IST is a fixed +05:30. */
const IST_OFFSET_MS = 330 * 60 * 1000;

/** YYYY-MM-DD of the moment in India. */
export function istDayKey(iso: string | Date) {
  const t = new Date(typeof iso === "string" ? iso : iso.getTime()).getTime() + IST_OFFSET_MS;
  return new Date(t).toISOString().slice(0, 10);
}

const dayFormat = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function dayLabel(key: string, now: Date = new Date()) {
  const today = istDayKey(now);
  const yesterday = istDayKey(new Date(now.getTime() - 86_400_000));
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return dayFormat.format(new Date(`${key}T00:00:00Z`));
}

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
export const formatTime = (iso: string) => timeFormat.format(new Date(iso));

export type DayGroup = { key: string; label: string; spendPaise: number; payments: Payment[] };

/** Newest day first; within a day newest first. Day totals count spend only. */
export function groupByDay(payments: Payment[], now: Date = new Date()): DayGroup[] {
  const groups = new Map<string, Payment[]>();
  for (const p of [...payments].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))) {
    const key = istDayKey(p.occurredAt);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.entries()].map(([key, list]) => ({
    key,
    label: dayLabel(key, now),
    spendPaise: list.filter(isSpend).reduce((s, p) => s + p.amountPaise, 0),
    payments: list,
  }));
}

/** Start (inclusive) and end (exclusive) of an IST calendar month; offset -1 = last month. */
export function monthRange(now: Date, offset = 0) {
  const [y, m] = istDayKey(now).split("-").map(Number);
  const start = Date.UTC(y, m - 1 + offset, 1) - IST_OFFSET_MS;
  const end = Date.UTC(y, m + offset, 1) - IST_OFFSET_MS;
  return { from: new Date(start), to: new Date(end) };
}

const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "Asia/Kolkata" });
export const monthName = (now: Date, offset = 0) =>
  monthFormat.format(new Date(monthRange(now, offset).from.getTime() + 86_400_000));

/** ISO instant → "YYYY-MM-DDTHH:mm" in IST, for <input type="datetime-local">. */
export function toIstInput(iso: string) {
  return new Date(Date.parse(iso) + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/** "YYYY-MM-DDTHH:mm" typed in IST → ISO instant with offset, or null if invalid. */
export function fromIstInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const t = Date.parse(`${value}:00+05:30`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}
