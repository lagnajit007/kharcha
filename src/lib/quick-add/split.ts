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
  return sum < totalPaise
    ? { state: "left", diff: totalPaise - sum }
    : { state: "over", diff: sum - totalPaise };
}
