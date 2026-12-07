import {
  computeSplitReconciliation,
  formatPaiseInput,
  formatSpokenRupees,
  splitEquallyPaise,
} from "./split-math";

describe("split math & visual tree reconciliation (Task 3C)", () => {
  it("splits evenly across 2 and 3 people and keeps sum equal to total with explicit paise remainder", () => {
    const two = splitEquallyPaise(20000, 2);
    expect(two.partsPaise).toEqual([10000, 10000]);
    expect(two.remainderPaise).toBe(0);

    const three = splitEquallyPaise(10000, 3);
    expect(three.partsPaise).toEqual([3334, 3333, 3333]);
    expect(three.remainderPaise).toBe(1);
    expect(three.partsPaise.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(formatPaiseInput(three.partsPaise[0]!)).toBe("33.34");
    expect(formatPaiseInput(three.partsPaise[1]!)).toBe("33.33");
  });

  it("reconciles remaining, over-allocated, balanced, and itemized whole-amount states", () => {
    const under = computeSplitReconciliation(10000, [3000, 5000]);
    expect(under.balanced).toBe(false);
    expect(under.remainingPaise).toBe(2000);
    expect(under.overPaise).toBe(0);

    const over = computeSplitReconciliation(10000, [6000, 5000]);
    expect(over.balanced).toBe(false);
    expect(over.remainingPaise).toBe(0);
    expect(over.overPaise).toBe(1000);

    const exact = computeSplitReconciliation(10000, [3334, 3333, 3333]);
    expect(exact.balanced).toBe(true);
    expect(exact.percentages).toEqual([34, 33, 33]);
    expect(exact.percentages.reduce((a, b) => a + b, 0)).toBe(100);

    // Itemised whole-payment tracking allocates 100% to one owed row without discarding items
    const fullItemised = computeSplitReconciliation(24700, [0, 24700]);
    expect(fullItemised.balanced).toBe(true);
    expect(fullItemised.percentages).toEqual([0, 100]);
  });

  it("formats TalkBack spoken rupees cleanly", () => {
    expect(formatSpokenRupees(10000)).toBe("100 rupees");
    expect(formatSpokenRupees(3334)).toBe("33 rupees and 34 paise");
  });

  it("preserves exact total paise across 2-way through 6-way equal splits and excludes owed share from own spend", () => {
    for (let n = 2; n <= 6; n++) {
      const total = 10_003;
      const split = splitEquallyPaise(total, n);
      expect(split.partsPaise.reduce((a, b) => a + b, 0)).toBe(total);
      const ownSpend = split.partsPaise[0]!;
      const owed = split.partsPaise.slice(1).reduce((a, b) => a + b, 0);
      expect(ownSpend + owed).toBe(total);
      expect(computeSplitReconciliation(total, [ownSpend, ...split.partsPaise.slice(1)]).balanced).toBe(true);
    }
  });
});
