/** Money is always integer paise. These helpers only format and parse; they never do float maths on totals. */

const whole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** ₹1,40,000 · ₹20.50 · ₹0.50 — Indian grouping, paise shown only when non-zero. */
export function formatINR(paise: number) {
  if (!Number.isInteger(paise)) throw new Error("formatINR expects integer paise");
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.trunc(abs / 100);
  const rest = abs % 100;
  const text = whole.format(rupees) + (rest ? `.${String(rest).padStart(2, "0")}` : "");
  return negative ? `-${text}` : text;
}

/**
 * Parses what someone typed on the keypad ("20", "20.5", "1,40,000") into paise, or null.
 * Works on the digits as text so 0.1 + 0.2 style float errors can't happen.
 */
export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  const m = cleaned.match(/^(\d{1,9})(?:\.(\d{0,2}))?$/);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return paise > 0 ? paise : null;
}
