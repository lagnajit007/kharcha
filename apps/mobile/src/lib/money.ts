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

const grouped = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Rupees and paise apart, for hero/title amounts where ₹ and paise are drawn smaller (DESIGN.md §3). */
export function inrParts(paise: number) {
  if (!Number.isInteger(paise)) throw new Error("inrParts expects integer paise");
  const abs = Math.abs(paise);
  const rest = abs % 100;
  return {
    negative: paise < 0,
    rupees: grouped.format(Math.trunc(abs / 100)),
    paise: rest ? String(rest).padStart(2, "0") : null,
  };
}

/** Chart labels: ₹950 · ₹12K · ₹1.4L · ₹2.5Cr (Indian units, one decimal when useful). */
export function formatINRCompact(paise: number) {
  const rupees = Math.abs(paise) / 100;
  const sign = paise < 0 ? "-" : "";
  const one = (n: number) => (n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10));
  if (rupees >= 1_00_00_000) return `${sign}₹${one(rupees / 1_00_00_000)}Cr`;
  if (rupees >= 1_00_000) return `${sign}₹${one(rupees / 1_00_000)}L`;
  if (rupees >= 1_000) return `${sign}₹${one(rupees / 1_000)}K`;
  return `${sign}₹${Math.round(rupees)}`;
}
