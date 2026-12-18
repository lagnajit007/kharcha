/** Splits a total into n integer-paise parts that always sum exactly; the remainder goes to the first. */
export function splitEvenly(totalPaise: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(totalPaise / n);
  const remainder = totalPaise - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0));
}

export type SplitState = { state: "ok" | "left" | "over"; diff: number };

/** How the item amounts compare with the payment total. Empty lines count as zero. */
export function splitStatus(totalPaise: number, lines: (number | null)[]): SplitState {
  const sum = lines.reduce<number>((acc, v) => acc + (v ?? 0), 0);
  if (sum === totalPaise) return { state: "ok", diff: 0 };
  return sum < totalPaise ? { state: "left", diff: totalPaise - sum } : { state: "over", diff: sum - totalPaise };
}

/** Rejects letters and extra decimal dots, keeping up to 2 decimal places for rupee inputs. */
export function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const dotIdx = cleaned.indexOf(".");
  if (dotIdx === -1) return cleaned;
  const whole = cleaned.slice(0, dotIdx);
  const frac = cleaned.slice(dotIdx + 1).replace(/\./g, "").slice(0, 2);
  return `${whole}.${frac}`;
}

/** Fills the last item row cleanly with remaining unallocated paise (clamped >= 0). */
export function fillLastWithRemainder(totalPaise: number, lines: (number | null)[]): number[] {
  if (lines.length === 0) return [];
  if (lines.length === 1) return [Math.max(0, totalPaise)];
  const head = lines.slice(0, -1).map((v) => Math.max(0, Math.round(v ?? 0)));
  const headSum = head.reduce((acc, v) => acc + v, 0);
  return [...head, Math.max(0, totalPaise - headSum)];
}

/**
 * Amount bucket for shop memory (PRD C2): nearby amounts at the same shop usually mean the same
 * item. Rounds to ₹5 under ₹100, ₹10 under ₹500, ₹50 under ₹2,000, then ₹100. Returns paise.
 */
export function amountBucket(paise: number) {
  const rupees = paise / 100;
  const step = rupees < 100 ? 5 : rupees < 500 ? 10 : rupees < 2000 ? 50 : 100;
  return Math.max(step, Math.round(rupees / step) * step) * 100;
}
