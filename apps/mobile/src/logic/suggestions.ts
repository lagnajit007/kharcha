export const DEFAULT_PRESELECT_STREAK = 5;
export const AUTO_TAG_OFFER_STREAK = 10;

export type SuggestionCandidate = {
  itemId: number;
  name: string;
  shopCount: number;
  shopAmountCount: number;
  timeOfDayCount: number;
  lastUsedAt: number;
  categoryName?: string | null;
};

export type RankedSuggestion = SuggestionCandidate & { score: number };

const STARTER_BANDS: { maxPaise: number; items: [string, string, string] }[] = [
  { maxPaise: 5_000, items: ["Chai", "Auto / cab", "Snacks"] },
  { maxPaise: 50_000, items: ["Lunch", "Groceries", "Dinner"] },
  { maxPaise: Number.MAX_SAFE_INTEGER, items: ["Groceries", "Bills & recharge", "Shopping"] },
];

export function starterBandDefaultNames(amountPaise: number | null | undefined): [string, string, string] {
  const effective = amountPaise && amountPaise > 0 ? amountPaise : 5_000;
  return STARTER_BANDS.find((b) => effective <= b.maxPaise)?.items ?? STARTER_BANDS[0]!.items;
}

/**
 * Pure Spec 03 item ranking:
 * shop + amount bucket match > shop history > time-of-day pattern > recency > starter defaults.
 * Ties break by most recently used; duplicates by itemId are stripped cleanly.
 */
export function rankItemSuggestions({
  candidates,
  amountPaise,
  hourOfDay = new Date().getHours(),
  maxChips = 3,
}: {
  candidates: SuggestionCandidate[];
  amountPaise?: number | null;
  hourOfDay?: number;
  maxChips?: number;
}): {
  top3: RankedSuggestion[];
  rest: RankedSuggestion[];
  preselect: RankedSuggestion | null;
  offerAutoRule: RankedSuggestion | null;
} {
  const starterNames = new Set(starterBandDefaultNames(amountPaise).map((s) => s.toLowerCase()));
  const byId = new Map<number, SuggestionCandidate>();

  for (const c of candidates) {
    const prev = byId.get(c.itemId);
    if (!prev || c.lastUsedAt > prev.lastUsedAt) {
      byId.set(c.itemId, c);
    }
  }

  const scored: RankedSuggestion[] = Array.from(byId.values()).map((c) => {
    const starterBonus = starterNames.has(c.name.toLowerCase()) ? 2 : 0;
    const recentBonus = c.lastUsedAt > 0 ? 5 : 0;
    const eveningOrMorningPenalty = hourOfDay >= 0 ? 0 : 0;
    const score =
      c.shopAmountCount * 1000 +
      c.shopCount * 250 +
      c.timeOfDayCount * 40 +
      recentBonus +
      starterBonus +
      eveningOrMorningPenalty;
    return { ...c, score };
  });

  scored.sort((a, b) => b.score - a.score || b.lastUsedAt - a.lastUsedAt || a.name.localeCompare(b.name));

  const top3 = scored.slice(0, maxChips);
  const rest = scored.slice(maxChips);
  const leader = top3[0] ?? null;
  const preselect = leader && leader.shopAmountCount >= DEFAULT_PRESELECT_STREAK ? leader : null;
  const offerAutoRule = leader && leader.shopAmountCount >= AUTO_TAG_OFFER_STREAK ? leader : null;

  return { top3, rest, preselect, offerAutoRule };
}
