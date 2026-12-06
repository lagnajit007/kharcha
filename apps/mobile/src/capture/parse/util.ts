/** Small helpers shared by the SMS rules. Pure functions; no logging of message text. */
import { istDayKey } from "@/lib/days";

const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "1,250.50" → 125050 paise. Returns null for anything that isn't a positive amount. */
export function toPaise(text: string | undefined): number | null {
  if (!text) return null;
  const m = text.replace(/,/g, "").match(/^(\d{1,9})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return paise > 0 ? paise : null;
}

/** First amount with a currency marker: Rs.250, Re 1, Rs 250.00, INR 1,250, ₹99, रु.50, रुपये 50. */
export function findAmount(body: string): number | null {
  const m = body.match(/(?:(?:\b(?:Rs\.?|Re\.?|INR))|₹|रु\.?|रुपये)\s*([\d,]+(?:\.\d{1,2})?)/i);
  return toPaise(m?.[1]);
}

const pad = (n: number) => String(n).padStart(2, "0");
const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));
const dayKey = (y: number, m: number, d: number) =>
  m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : null;

/** A date written in the SMS, as an IST day key: 12Jan26, 08-Nov-25, 15-12-25, 14/11/2025, 2025-11-07. */
export function findStatedDate(body: string): string | null {
  let m = body.match(/\b(\d{1,2})[- ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[- ]?(\d{2,4})\b/i);
  if (m) return dayKey(fullYear(m[3]), MONTHS.indexOf(m[2].toLowerCase()) + 1, Number(m[1]));
  m = body.match(/\b(20\d{2})-(\d{2})-(\d{2})/);
  if (m) return dayKey(Number(m[1]), Number(m[2]), Number(m[3]));
  m = body.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/);
  if (m) return dayKey(fullYear(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

/**
 * When the payment happened. The SMS arrival time is the best clock; if the message states a
 * different day (a delayed SMS), use noon IST on that day. Never later than arrival (edge 25).
 */
export function occurredAt(statedDate: string | null, receivedAt: number): number {
  if (!statedDate || statedDate === istDayKey(receivedAt)) return receivedAt;
  const [y, mo, d] = statedDate.split("-").map(Number);
  const noonIst = Date.UTC(y, mo - 1, d, 12) - IST_OFFSET_MS;
  return Math.min(noonIst, receivedAt);
}

/** Bank from a DLT sender header such as "AX-SBIUPI-S" or "VM-HDFCBK". */
export function bankFromSender(sender: string): string | null {
  const s = sender.toUpperCase();
  if (/SBI/.test(s)) return "SBI";
  if (/HDFC/.test(s)) return "HDFC";
  if (/ICICI/.test(s)) return "ICICI";
  if (/AXIS/.test(s)) return "Axis";
  if (/KOTAK/.test(s)) return "Kotak";
  if (/YESBNK/.test(s)) return "Yes";
  if (/CANBNK/.test(s)) return "Canara";
  return null;
}

export const UPI_ID = /\b[\w.-]{2,}@[a-z][a-z0-9]{1,15}\b/i;
export const last4 = (digits: string | undefined) => (digits ? digits.slice(-4) : null);
export const clean = (name: string | undefined) => {
  const n = name
    ?.replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:-]+$/, "");
  return n ? n : null;
};

/**
 * A copy of a message that is safe to share for "send format to developer" (B9): numbers, UPI IDs
 * and names after "to"/"from" are masked, the wording and layout stay. Runs on the phone only.
 */
export function maskMessage(body: string) {
  return body
    .replace(/\b[\w.-]{2,}@[a-z][a-z0-9]{1,15}\b/gi, "name@bank")
    .replace(
      /\b(to|from|by|trf to|transfer from)\s+((?:[A-Z][\w.&'-]*\s?){1,4})/g,
      (_, lead: string) => `${lead} NAME `,
    )
    .replace(/\d/g, "9");
}
