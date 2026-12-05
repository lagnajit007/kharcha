import { formatINR, formatINRCompact, inrParts, parseRupees } from "./money";
import { amountBucket, splitEvenly, splitStatus } from "./split";
import { dayLabel, groupByDay, isFuture, istDayKey, monthName, monthOffsetForTimestamp, monthRange } from "./days";

const NOW = Date.parse("2026-11-28T10:00:00+05:30");

describe("money", () => {
  it("formats paise with Indian grouping", () => {
    expect(formatINR(140000_00)).toBe("₹1,40,000");
    expect(formatINR(1_00_00_000_00)).toBe("₹1,00,00,000");
    expect(formatINR(2050)).toBe("₹20.50");
    expect(formatINR(50)).toBe("₹0.50");
    expect(() => formatINR(10.5)).toThrow();
  });

  it("parses keypad input to paise without float errors", () => {
    expect(parseRupees("20")).toBe(2000);
    expect(parseRupees("20.5")).toBe(2050);
    expect(parseRupees("0.10")).toBe(10);
    expect(parseRupees("1,40,000")).toBe(140000_00);
    expect(parseRupees("₹ 99.99")).toBe(9999);
    for (const bad of ["", "0", "abc", "1.234", "-5", "1e3"]) expect(parseRupees(bad)).toBeNull();
  });
});

describe("split and amount buckets", () => {
  it("splits without losing a paisa", () => {
    expect(splitEvenly(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEvenly(31200, 7).reduce((a, b) => a + b, 0)).toBe(31200);
    expect(splitEvenly(100, 0)).toEqual([]);
  });

  it("reports left, over or ok", () => {
    expect(splitStatus(10000, [6000, 3000])).toEqual({ state: "left", diff: 1000 });
    expect(splitStatus(10000, [6000, 5000])).toEqual({ state: "over", diff: 1000 });
    expect(splitStatus(10000, [6000, null, 4000])).toEqual({ state: "ok", diff: 0 });
  });

  it("puts nearby amounts in the same bucket so ₹20 chai and ₹40 cigarettes stay apart", () => {
    expect(amountBucket(2000)).toBe(2000);
    expect(amountBucket(2100)).toBe(2000);
    expect(amountBucket(4000)).toBe(4000);
    expect(amountBucket(2000)).not.toBe(amountBucket(4000));
    expect(amountBucket(29900)).toBe(30000);
    expect(amountBucket(184000)).toBe(185000);
    expect(amountBucket(100)).toBe(500);
  });
});

describe("days (IST)", () => {
  it("splits days at IST midnight", () => {
    expect(istDayKey(Date.parse("2026-11-27T18:00:00Z"))).toBe("2026-11-27"); // 23:30 IST
    expect(istDayKey(Date.parse("2026-11-27T19:00:00Z"))).toBe("2026-11-28"); // 00:30 IST
  });

  it("labels days and months", () => {
    expect(dayLabel("2026-11-28", NOW)).toBe("Today");
    expect(dayLabel("2026-11-27", NOW)).toBe("Yesterday");
    expect(dayLabel("2026-11-24", NOW)).toMatch(/Tue.*24 Nov/);
    expect(monthName(NOW)).toBe("November");
    expect(monthName(NOW, -1)).toBe("October");
  });

  it("finds IST month boundaries, including across a year", () => {
    expect(new Date(monthRange(NOW).from).toISOString()).toBe("2026-10-31T18:30:00.000Z");
    expect(new Date(monthRange(NOW).to).toISOString()).toBe("2026-11-30T18:30:00.000Z");
    const jan = Date.parse("2027-01-10T10:00:00+05:30");
    expect(new Date(monthRange(jan, -1).from).toISOString()).toBe("2026-11-30T18:30:00.000Z");
  });

  it("maps a payment timestamp to its global month offset in IST", () => {
    const january = Date.parse("2026-01-01T00:00:00+05:30");
    expect(monthOffsetForTimestamp(january, Date.parse("2025-12-31T23:59:00+05:30"))).toBe(-1);
    expect(monthOffsetForTimestamp(january, january)).toBe(0);
  });

  it("flags future-dated payments beyond a small clock allowance", () => {
    expect(isFuture(NOW + 60_000, NOW)).toBe(false);
    expect(isFuture(NOW + 60 * 60_000, NOW)).toBe(true);
  });

  it("groups newest first", () => {
    const rows = [
      { id: 1, occurredAt: Date.parse("2026-11-27T09:00:00+05:30") },
      { id: 2, occurredAt: Date.parse("2026-11-28T09:00:00+05:30") },
      { id: 3, occurredAt: Date.parse("2026-11-28T08:00:00+05:30") },
    ];
    expect(groupByDay(rows, NOW).map((g) => [g.label, g.items.map((r) => r.id)])).toEqual([
      ["Today", [2, 3]],
      ["Yesterday", [1]],
    ]);
  });
});

describe("DESIGN.md §3 rupee formats", () => {
  it("splits rupees and paise for big amounts", () => {
    expect(inrParts(140000_00)).toEqual({ negative: false, rupees: "1,40,000", paise: null });
    expect(inrParts(2050)).toEqual({ negative: false, rupees: "20", paise: "50" });
  });
  it("compacts chart labels in Indian units", () => {
    expect(formatINRCompact(950_00)).toBe("₹950");
    expect(formatINRCompact(12_000_00)).toBe("₹12K");
    expect(formatINRCompact(1_40_000_00)).toBe("₹1.4L");
    expect(formatINRCompact(2_50_00_000_00)).toBe("₹2.5Cr");
  });
});
