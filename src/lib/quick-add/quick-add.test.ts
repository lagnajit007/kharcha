import { describe, expect, it } from "vitest";
import { splitEvenly, splitStatus } from "./split";
import { suggestForShop, type MemoryRow, type ItemOption } from "./suggest";
import { quickAddSchema } from "./schema";

describe("splitEvenly", () => {
  it("splits without losing a paisa, remainder to the first line", () => {
    expect(splitEvenly(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEvenly(10001, 2)).toEqual([5001, 5000]);
    expect(splitEvenly(2000, 1)).toEqual([2000]);
    for (const [total, n] of [
      [31200, 7],
      [1, 3],
      [99999, 4],
    ]) {
      const parts = splitEvenly(total, n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
      expect(parts.every(Number.isInteger)).toBe(true);
    }
  });

  it("returns nothing for zero lines", () => {
    expect(splitEvenly(1000, 0)).toEqual([]);
  });
});

describe("splitStatus", () => {
  it("reports what is left, over, or balanced", () => {
    expect(splitStatus(10000, [6000, 3000])).toEqual({ state: "left", diff: 1000 });
    expect(splitStatus(10000, [6000, 5000])).toEqual({ state: "over", diff: 1000 });
    expect(splitStatus(10000, [6000, 4000])).toEqual({ state: "ok", diff: 0 });
    expect(splitStatus(10000, [6000, null])).toEqual({ state: "left", diff: 4000 });
  });
});

const items: ItemOption[] = [
  { id: "milk", name: "Milk", is_usual: true },
  { id: "chai", name: "Chai", is_usual: true },
  { id: "cig", name: "Cigarettes", is_usual: false },
  { id: "bus", name: "Bus", is_usual: false },
];

const mem = (item_id: string, times_seen: number, last_upi_app = "navi"): MemoryRow => ({
  shop_id: "shop1",
  item_id,
  times_seen,
  last_upi_app: last_upi_app as MemoryRow["last_upi_app"],
  updated_at: `2026-11-2${times_seen}T10:00:00Z`,
});

describe("suggestForShop (shop memory)", () => {
  it("pre-selects the top item once a shop has 3 entries for it", () => {
    const s = suggestForShop({
      shopId: "shop1",
      memory: [mem("cig", 3), mem("milk", 1)],
      items,
      lastUsedApp: "gpay",
      profileApps: ["gpay", "navi"],
    });
    expect(s.selectedItemIds).toEqual(["cig"]);
    expect(s.itemOrder.slice(0, 2)).toEqual(["cig", "milk"]);
  });

  it("doesn't pre-select anything with only 2 entries, but still orders by memory", () => {
    const s = suggestForShop({
      shopId: "shop1",
      memory: [mem("cig", 2)],
      items,
      lastUsedApp: null,
      profileApps: ["gpay"],
    });
    expect(s.selectedItemIds).toEqual([]);
    expect(s.itemOrder[0]).toBe("cig");
  });

  it("puts usual items next, then the rest alphabetically", () => {
    const s = suggestForShop({
      shopId: null,
      memory: [],
      items,
      lastUsedApp: null,
      profileApps: ["gpay"],
    });
    expect(s.itemOrder).toEqual(["chai", "milk", "bus", "cig"]);
    expect(s.selectedItemIds).toEqual([]);
  });

  it("picks the UPI app: shop's last app, else last used, else first onboarding app", () => {
    const base = { items, profileApps: ["gpay", "bhim"] as const };
    expect(
      suggestForShop({
        ...base,
        shopId: "shop1",
        memory: [mem("milk", 1, "bhim")],
        lastUsedApp: "gpay",
      }).upiApp,
    ).toBe("bhim");
    expect(suggestForShop({ ...base, shopId: "new", memory: [], lastUsedApp: "bhim" }).upiApp).toBe(
      "bhim",
    );
    expect(suggestForShop({ ...base, shopId: null, memory: [], lastUsedApp: null }).upiApp).toBe(
      "gpay",
    );
  });

  it("never suggests an app the user no longer has", () => {
    const s = suggestForShop({
      shopId: "shop1",
      memory: [mem("milk", 1, "paytm")],
      items,
      lastUsedApp: "phonepe",
      profileApps: ["gpay", "navi"],
    });
    expect(s.upiApp).toBe("gpay");
  });

  it("ignores memory from other shops", () => {
    const other = { ...mem("bus", 5), shop_id: "shop2" };
    const s = suggestForShop({
      shopId: "shop1",
      memory: [other],
      items,
      lastUsedApp: null,
      profileApps: ["gpay"],
    });
    expect(s.selectedItemIds).toEqual([]);
  });
});

describe("quickAddSchema", () => {
  const valid = {
    amountPaise: 2000,
    shop: "Umbika Shahu",
    upiApp: "gpay",
    note: "",
    lines: [{ itemId: "milk", amountPaise: 2000 }],
  };

  it("accepts a normal payment and trims the shop", () => {
    const r = quickAddSchema.parse({ ...valid, shop: "  Umbika   Shahu " });
    expect(r.shop).toBe("Umbika Shahu");
    expect(r.note).toBeNull();
  });

  it("rejects zero, fractional or huge amounts", () => {
    for (const amountPaise of [0, -5, 10.5, 1_000_000_01]) {
      expect(
        quickAddSchema.safeParse({ ...valid, amountPaise, lines: [] }).success,
        String(amountPaise),
      ).toBe(false);
    }
  });

  it("requires a shop and a known UPI app", () => {
    expect(quickAddSchema.safeParse({ ...valid, shop: "  " }).success).toBe(false);
    expect(quickAddSchema.safeParse({ ...valid, upiApp: "venmo" }).success).toBe(false);
  });

  it("requires item lines to add up to the total", () => {
    const r = quickAddSchema.safeParse({
      ...valid,
      amountPaise: 10000,
      lines: [
        { itemId: "milk", amountPaise: 6000 },
        { itemName: "Bread", amountPaise: 3000 },
      ],
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toMatch(/add up/);
  });

  it("allows a payment with no items (it goes to the Inbox untagged)", () => {
    expect(quickAddSchema.safeParse({ ...valid, lines: [] }).success).toBe(true);
  });

  it("needs each line to name an item", () => {
    expect(quickAddSchema.safeParse({ ...valid, lines: [{ amountPaise: 2000 }] }).success).toBe(
      false,
    );
  });
});
