import { homeComparison } from "./home-comparison";

describe("Home month comparison copy", () => {
  const label = "October";

  it.each([
    [0, 12_000, true, true, "Nothing spent yet this month"],
    [8_000, 0, true, false, "No spending in October"],
    [0, 0, false, true, null],
    [150_000, 100_000, true, false, "₹500 more than October · 50%"],
    [50_000, 100_000, true, false, "₹500 less than October · 50%"],
    [100_000, 100_000, true, false, "Same as October"],
    [8_000, 0, false, false, "First month on Kharcha"],
    [0, 10_000, true, false, "₹100 less than October"],
  ] as const)("formats %i vs %i", (current, previous, priorHistory, currentMonth, expected) => {
    expect(homeComparison(current, previous, priorHistory, currentMonth, label)).toBe(expected);
  });

  it("does not exaggerate small baselines with a percentage", () => {
    expect(homeComparison(59_999, 49_999, true, false, label)).toBe("₹100 more than October");
    expect(homeComparison(60_000, 50_000, true, false, label)).toBe("₹100 more than October · 20%");
  });
});
