/** Money is always integer paise. These helpers only format; they never do float maths on totals. */

const whole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
  numberingSystem: "latn",
});
const withPaise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  numberingSystem: "latn",
});

/** ₹1,40,000 · ₹20.50 · ₹0.50 — Indian grouping, paise shown only when non-zero. */
export function formatINR(paise: number) {
  if (!Number.isInteger(paise)) throw new Error("formatINR expects integer paise");
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.trunc(abs / 100);
  const rest = abs % 100;
  // Format the rupee part as an integer, and append paise as digits, so no float rounding creeps in.
  const text =
    rest === 0
      ? whole.format(rupees)
      : withPaise.format(rupees).replace(/\.00$/, `.${String(rest).padStart(2, "0")}`);
  return negative ? `-${text}` : text;
}
