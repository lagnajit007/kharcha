import { describe, expect, it } from "vitest";
import type { Payment } from "./types";
import { dayLabel, groupByDay, istDayKey, monthRange } from "./days";
import { applyFilters, filtersToQuery, parseFilters } from "./filters";
import { compareMonths, summarize, type SpendRow } from "./summary";
import { buildInbox } from "./inbox";

const NOW = new Date("2026-11-28T10:00:00+05:30");

function pay(
  p: Partial<Payment> & { id: string; amountPaise: number; occurredAt: string },
): Payment {
  return {
    direction: "debit",
    upiApp: "gpay",
    source: "manual",
    status: "tagged",
    isTransfer: false,
    isSample: false,
    note: null,
    shop: { id: "s1", name: "Kirana" },
    lines: [],
    ...p,
  };
}

describe("days (IST)", () => {
  it("puts 11:30 pm and 12:30 am IST on different days", () => {
    expect(istDayKey("2026-11-27T18:00:00Z")).toBe("2026-11-27"); // 23:30 IST
    expect(istDayKey("2026-11-27T19:00:00Z")).toBe("2026-11-28"); // 00:30 IST next day
  });

  it("labels today, yesterday and older days", () => {
    expect(dayLabel("2026-11-28", NOW)).toBe("Today");
    expect(dayLabel("2026-11-27", NOW)).toBe("Yesterday");
    expect(dayLabel("2026-11-24", NOW)).toBe("Tue, 24 Nov");
  });

  it("groups newest first with each day's spend, excluding transfers", () => {
    const groups = groupByDay(
      [
        pay({ id: "a", amountPaise: 2000, occurredAt: "2026-11-28T03:00:00Z" }),
        pay({ id: "b", amountPaise: 50000, occurredAt: "2026-11-28T04:00:00Z", isTransfer: true }),
        pay({ id: "c", amountPaise: 3000, occurredAt: "2026-11-27T03:00:00Z" }),
      ],
      NOW,
    );
    expect(groups.map((g) => [g.label, g.spendPaise, g.payments.map((p) => p.id)])).toEqual([
      ["Today", 2000, ["b", "a"]],
      ["Yesterday", 3000, ["c"]],
    ]);
  });

  it("finds IST month boundaries", () => {
    const { from, to } = monthRange(NOW, 0);
    expect(from.toISOString()).toBe("2026-10-31T18:30:00.000Z"); // 1 Nov 00:00 IST
    expect(to.toISOString()).toBe("2026-11-30T18:30:00.000Z"); // 1 Dec 00:00 IST
    expect(monthRange(NOW, -1).from.toISOString()).toBe("2026-09-30T18:30:00.000Z");
  });
});

describe("filters", () => {
  const list = [
    pay({
      id: "milk",
      amountPaise: 3000,
      occurredAt: "2026-11-28T03:00:00Z",
      upiApp: "navi",
      lines: [
        {
          id: "l1",
          itemId: "i-milk",
          itemName: "Milk",
          categoryId: "c-groc",
          amountPaise: 3000,
          quantity: 1,
        },
      ],
    }),
    pay({
      id: "zepto",
      amountPaise: 9000,
      occurredAt: "2026-11-27T03:00:00Z",
      upiApp: "phonepe",
      note: "party snacks",
      shop: { id: "s2", name: "Zepto" },
      lines: [
        {
          id: "l2",
          itemId: "i-snack",
          itemName: "Snacks",
          categoryId: "c-food",
          amountPaise: 7000,
          quantity: 1,
        },
        {
          id: "l3",
          itemId: "i-milk",
          itemName: "Milk",
          categoryId: "c-groc",
          amountPaise: 2000,
          quantity: 1,
        },
      ],
    }),
  ];

  it("searches shop, note and item names, any case", () => {
    expect(applyFilters(list, { q: "zep" }).map((p) => p.id)).toEqual(["zepto"]);
    expect(applyFilters(list, { q: "PARTY" }).map((p) => p.id)).toEqual(["zepto"]);
    expect(applyFilters(list, { q: "milk" }).map((p) => p.id)).toEqual(["milk", "zepto"]);
  });

  it("filters by app, shop, category and item together", () => {
    expect(applyFilters(list, { app: "navi" }).map((p) => p.id)).toEqual(["milk"]);
    expect(applyFilters(list, { shop: "s2" }).map((p) => p.id)).toEqual(["zepto"]);
    expect(applyFilters(list, { category: "c-food" }).map((p) => p.id)).toEqual(["zepto"]);
    expect(applyFilters(list, { item: "i-milk", app: "phonepe" }).map((p) => p.id)).toEqual([
      "zepto",
    ]);
  });

  it("round-trips through the URL", () => {
    const f = { q: "chai", app: "bhim", item: "i1" };
    expect(parseFilters(new URLSearchParams(filtersToQuery(f)))).toEqual(f);
    expect(parseFilters(new URLSearchParams("app=venmo&x=1"))).toEqual({});
  });
});

describe("summary", () => {
  const names = {
    items: { i1: "Milk", i2: "Cigarettes" },
    categories: { c1: "Groceries", c2: "Habits" },
    shops: { s1: "Kirana", s2: "Paan stall" },
  };
  const row = (r: Partial<SpendRow> & { amountPaise: number }): SpendRow => ({
    transactionId: "t",
    occurredAt: "2026-11-10T03:00:00Z",
    shopId: "s1",
    upiApp: "gpay",
    itemId: null,
    categoryId: null,
    quantity: 1,
    ...r,
  });

  // Fixture: spend_lines already excludes transfers and credits (tested in PGlite).
  const rows: SpendRow[] = [
    row({ transactionId: "t1", amountPaise: 3000, itemId: "i1", categoryId: "c1" }),
    row({ transactionId: "t2", amountPaise: 3000, itemId: "i1", categoryId: "c1", upiApp: "navi" }),
    row({
      transactionId: "t3",
      amountPaise: 4000,
      itemId: "i2",
      categoryId: "c2",
      shopId: "s2",
      quantity: 2,
    }),
    row({ transactionId: "t4", amountPaise: 21200, shopId: "s2" }), // untagged
  ];

  it("totals exactly and breaks down by item, category, shop and app", () => {
    const s = summarize(rows, names);
    expect(s.totalPaise).toBe(31200);
    expect(s.paymentCount).toBe(4);
    expect(s.byItem.map((r) => [r.name, r.totalPaise, r.count, r.quantity])).toEqual([
      ["No items yet", 21200, 1, 1],
      ["Milk", 6000, 2, 2],
      ["Cigarettes", 4000, 1, 2],
    ]);
    expect(s.byCategory.map((r) => [r.name, r.totalPaise])).toEqual([
      ["Uncategorised", 21200],
      ["Groceries", 6000],
      ["Habits", 4000],
    ]);
    expect(s.byShop.map((r) => [r.name, r.totalPaise, r.count])).toEqual([
      ["Paan stall", 25200, 2],
      ["Kirana", 6000, 2],
    ]);
    expect(s.byApp.map((r) => [r.id, r.totalPaise])).toEqual([
      ["gpay", 28200],
      ["navi", 3000],
    ]);
    expect(s.topItems.map((r) => r.name)).toEqual(["Milk", "Cigarettes"]);
    expect(s.byItem.reduce((a, r) => a + r.totalPaise, 0)).toBe(s.totalPaise);
  });

  it("counts a multi-item payment once", () => {
    const s = summarize(
      [
        row({ transactionId: "z", amountPaise: 7000, itemId: "i1", categoryId: "c1" }),
        row({ transactionId: "z", amountPaise: 2000, itemId: "i2", categoryId: "c2" }),
      ],
      names,
    );
    expect(s.paymentCount).toBe(1);
    expect(s.byShop[0].count).toBe(1);
  });

  it("compares with last month", () => {
    expect(compareMonths(15000, 10000)).toEqual({ diffPaise: 5000, percent: 50 });
    expect(compareMonths(5000, 10000)).toEqual({ diffPaise: -5000, percent: -50 });
    expect(compareMonths(5000, 0)).toEqual({ diffPaise: 5000, percent: null });
  });
});

describe("inbox", () => {
  it("lists untagged payments and possible duplicates, newest first", () => {
    const manual = pay({ id: "lunch", amountPaise: 15000, occurredAt: "2026-11-24T08:00:00Z" });
    const stmt = pay({
      id: "stmt",
      amountPaise: 15000,
      occurredAt: "2026-11-25T00:00:00Z",
      source: "statement",
      status: "untagged",
      lines: [],
    });
    const untagged = pay({
      id: "med",
      amountPaise: 21200,
      occurredAt: "2026-11-27T08:00:00Z",
      status: "untagged",
    });
    const transfer = pay({
      id: "rahul",
      amountPaise: 200000,
      occurredAt: "2026-11-22T08:00:00Z",
      status: "untagged",
      isTransfer: true,
    });
    const sameSourceTwin = pay({
      id: "milk2",
      amountPaise: 3000,
      occurredAt: "2026-11-27T03:00:00Z",
    });
    const sameSourceTwin2 = pay({
      id: "milk1",
      amountPaise: 3000,
      occurredAt: "2026-11-26T03:00:00Z",
    });

    const inbox = buildInbox([manual, stmt, untagged, transfer, sameSourceTwin, sameSourceTwin2]);
    expect(inbox.untagged.map((p) => p.id)).toEqual(["med"]); // the statement row is shown as a duplicate instead
    expect(inbox.duplicates.map((d) => [d.payment.id, d.candidates.map((c) => c.id)])).toEqual([
      ["stmt", ["lunch"]],
    ]);
    expect(inbox.count).toBe(2);
  });

  it("offers every candidate when two payments on one day could match", () => {
    const a = pay({ id: "a", amountPaise: 5000, occurredAt: "2026-11-20T04:00:00Z" });
    const b = pay({ id: "b", amountPaise: 5000, occurredAt: "2026-11-20T12:00:00Z" });
    const stmt = pay({
      id: "s",
      amountPaise: 5000,
      occurredAt: "2026-11-21T00:00:00Z",
      source: "statement",
    });
    const far = pay({ id: "far", amountPaise: 5000, occurredAt: "2026-11-25T00:00:00Z" });
    const inbox = buildInbox([a, b, stmt, far]);
    expect(inbox.duplicates[0].candidates.map((c) => c.id).sort()).toEqual(["a", "b"]);
  });

  it("is empty when everything is tagged", () => {
    expect(
      buildInbox([pay({ id: "x", amountPaise: 100, occurredAt: "2026-11-20T04:00:00Z" })]).count,
    ).toBe(0);
  });
});

describe("IST datetime input", () => {
  it("round-trips an instant through the datetime-local value in IST", async () => {
    const { toIstInput, fromIstInput } = await import("./days");
    expect(toIstInput("2026-11-27T18:00:00Z")).toBe("2026-11-27T23:30");
    expect(fromIstInput("2026-11-27T23:30")).toBe("2026-11-27T18:00:00.000Z");
    expect(fromIstInput("27/11/2026")).toBeNull();
  });
});
