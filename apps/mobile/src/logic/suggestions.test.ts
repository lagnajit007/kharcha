import {
  DEFAULT_PRESELECT_STREAK,
  rankItemSuggestions,
  starterBandDefaultNames,
  type SuggestionCandidate,
} from "./suggestions";

describe("Spec 03 item suggestions ranking", () => {
  it("ranks shop + amount match above overall shop frequency, time-of-day, recents, and starter defaults", () => {
    const candidates: SuggestionCandidate[] = [
      { itemId: 1, name: "Chai", shopCount: 1, shopAmountCount: 0, timeOfDayCount: 5, lastUsedAt: 900 },
      { itemId: 2, name: "Lunch", shopCount: 2, shopAmountCount: 2, timeOfDayCount: 1, lastUsedAt: 800 },
      { itemId: 3, name: "Coffee", shopCount: 4, shopAmountCount: 0, timeOfDayCount: 0, lastUsedAt: 700 },
      { itemId: 4, name: "Milk", shopCount: 0, shopAmountCount: 0, timeOfDayCount: 0, lastUsedAt: 950 },
    ];
    const ranked = rankItemSuggestions({ candidates, amountPaise: 15_000, hourOfDay: 13 });
    expect(ranked.top3.map((c) => c.name)).toEqual(["Lunch", "Coffee", "Chai"]);
    expect(ranked.top3).toHaveLength(3);
  });

  it("breaks equal-weight ties by most recently used item without duplicates", () => {
    const candidates: SuggestionCandidate[] = [
      { itemId: 10, name: "Pasta", shopCount: 2, shopAmountCount: 1, timeOfDayCount: 0, lastUsedAt: 100 },
      { itemId: 11, name: "Coffee", shopCount: 2, shopAmountCount: 1, timeOfDayCount: 0, lastUsedAt: 500 },
      { itemId: 11, name: "Coffee", shopCount: 2, shopAmountCount: 1, timeOfDayCount: 0, lastUsedAt: 500 },
      { itemId: 12, name: "Juice", shopCount: 2, shopAmountCount: 1, timeOfDayCount: 0, lastUsedAt: 300 },
    ];
    const ranked = rankItemSuggestions({ candidates, amountPaise: 5_000, hourOfDay: 10 });
    expect(ranked.top3.map((c) => c.name)).toEqual(["Coffee", "Juice", "Pasta"]);
  });

  it("preselects top item at 5 identical shop+amount tags and offers a rule at 10", () => {
    const candidates: SuggestionCandidate[] = [
      {
        itemId: 7,
        name: "Coffee",
        shopCount: DEFAULT_PRESELECT_STREAK,
        shopAmountCount: DEFAULT_PRESELECT_STREAK,
        timeOfDayCount: 2,
        lastUsedAt: 1000,
      },
      { itemId: 8, name: "Snacks", shopCount: 1, shopAmountCount: 0, timeOfDayCount: 0, lastUsedAt: 900 },
    ];
    const ranked = rankItemSuggestions({ candidates, amountPaise: 12_000, hourOfDay: 9 });
    expect(ranked.preselect?.itemId).toBe(7);
    expect(ranked.offerAutoRule).toBeNull();
    const ten = rankItemSuggestions({
      candidates: [{ ...candidates[0], shopCount: 10, shopAmountCount: 10 }],
      amountPaise: 12_000,
      hourOfDay: 9,
    });
    expect(ten.offerAutoRule?.itemId).toBe(7);
  });

  it("returns starter amount-band defaults when no history matches", () => {
    expect(starterBandDefaultNames(2_000)).toEqual(["Chai", "Auto / cab", "Snacks"]);
    expect(starterBandDefaultNames(25_000)).toEqual(["Lunch", "Groceries", "Dinner"]);
    expect(starterBandDefaultNames(200_000)).toEqual(["Groceries", "Bills & recharge", "Shopping"]);
  });
});
