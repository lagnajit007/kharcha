export type SplitParticipant = {
  id: string;
  label: string;
  amountText: string;
  isRemainderRecipient?: boolean;
};

export type EqualSplitResult = {
  partsPaise: number[];
  remainderPaise: number;
  basePaise: number;
};

/** Divides `totalPaise` across `peopleCount` (>= 2), assigning leftover paise visibly to the first row(s). */
export function splitEquallyPaise(totalPaise: number, peopleCount: number): EqualSplitResult {
  const safeTotal = Math.max(0, Math.round(totalPaise));
  const count = Math.max(2, Math.floor(peopleCount));
  const basePaise = Math.floor(safeTotal / count);
  const remainderPaise = safeTotal - basePaise * count;
  const partsPaise = Array.from({ length: count }, (_, i) => basePaise + (i < remainderPaise ? 1 : 0));
  return { partsPaise, remainderPaise, basePaise };
}

export function formatPaiseInput(paise: number): string {
  const safe = Math.max(0, Math.round(paise));
  if (safe % 100 === 0) return String(safe / 100);
  return (safe / 100).toFixed(2).replace(/0$/, "");
}

export function computeSplitPercentages(totalPaise: number, partsPaise: number[]): number[] {
  if (totalPaise <= 0 || partsPaise.length === 0) return partsPaise.map(() => 0);
  const raw = partsPaise.map((p) => (Math.max(0, p) / totalPaise) * 100);
  const floors = raw.map((x) => Math.floor(x));
  const allocated = partsPaise.reduce((s, p) => s + Math.max(0, p), 0);
  if (allocated !== totalPaise) {
    return raw.map((x) => Math.round(x));
  }
  let left = 100 - floors.reduce((s, v) => s + v, 0);
  const order = raw
    .map((val, idx) => ({ idx, frac: val - floors[idx]! }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && left > 0; i++) {
    floors[order[i]!.idx]! += 1;
    left--;
  }
  return floors;
}

export function computeSplitReconciliation(totalPaise: number, partsPaise: number[]) {
  const allocatedPaise = partsPaise.reduce((s, p) => s + Math.max(0, p), 0);
  const diffPaise = totalPaise - allocatedPaise;
  return {
    allocatedPaise,
    remainingPaise: Math.max(0, diffPaise),
    overPaise: Math.max(0, -diffPaise),
    balanced: allocatedPaise === totalPaise && totalPaise > 0,
    percentages: computeSplitPercentages(totalPaise, partsPaise),
  };
}

export function formatSpokenRupees(paise: number): string {
  const safe = Math.max(0, Math.round(paise));
  const rupees = Math.floor(safe / 100);
  const rem = safe % 100;
  if (rem === 0) return `${rupees} ${rupees === 1 ? "rupee" : "rupees"}`;
  return `${rupees} ${rupees === 1 ? "rupee" : "rupees"} and ${rem} paise`;
}
