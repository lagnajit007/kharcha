import { eq } from "drizzle-orm";
import { createTestDb, migrationFiles } from "./test-db";
import type { Db } from "./types";
import { autoRule, goal, payment, sourceEvent } from "./schema";
import {
  InputError,
  addItem,
  archiveItem,
  attachReceiptToPayment,
  countPayments,
  countTaggedPayments,
  countToTag,
  createAutoRule,
  deleteAutoRule,
  deleteGoal,
  deletePayment,
  deleteUnusedItem,
  findMatchingPaymentsForReceipt,
  findPaymentByUpiRef,
  getPayment,
  getSetting,
  itemBreakdowns,
  itemDetail,
  listAutoRules,
  listGoalsWithProgress,
  listItems,
  listOwedToMe,
  listPayments,
  listShopDetails,
  listToTag,
  markPaidForOther,
  matchAutoRule,
  mergeItems,
  mergeShops,
  monthSummary,
  monthlyRecap,
  renameItem,
  savePayment,
  searchPaymentIds,
  seedStarter,
  setSetting,
  settleOwedPayment,
  shouldOfferAutoRule,
  skipPayment,
  suggestItems,
  tagPayment,
  tagSuggestions,
  toggleAutoRule,
  unsettleOwedPayment,
  unskipPayment,
  untagPayment,
  updatePayment,
  upsertGoal,
} from "./repo";
import { STARTER_ITEMS } from "../lib/starter";

// Fixed "now": 28 Nov 2026, 10:00 IST.
const NOW = Date.parse("2026-11-28T10:00:00+05:30");
const at = (iso: string) => Date.parse(iso);

async function fresh() {
  const { db, raw } = await createTestDb();
  seedStarter(db);
  return { db, raw };
}

function itemId(db: Db, name: string) {
  const found = listItems(db).find((i) => i.name.toLowerCase() === name.toLowerCase());
  if (!found) throw new Error(`no item ${name}`);
  return found.id;
}

describe("migrations and starter data (A2, A7)", () => {
  it("apply cleanly and create the Phase A tables plus search", async () => {
    const { raw } = await createTestDb();
    expect(migrationFiles().length).toBeGreaterThanOrEqual(2);
    const tables = raw
      .exec("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'")[0]
      .values.map((r) => r[0]);
    for (const t of ["category", "item", "shop", "payment", "item_line", "shop_item_stat", "setting", "payment_fts"]) {
      expect(tables).toContain(t);
    }
  });

  it("seeds about 30 starter items in starter categories, once", async () => {
    const { db } = await fresh();
    seedStarter(db);
    const items = listItems(db);
    expect(items.length).toBe(STARTER_ITEMS.length);
    expect(items.length).toBeGreaterThanOrEqual(28);
    for (const name of ["Milk", "Chai", "Cigarettes", "Metro", "Groceries", "Snacks", "Fuel", "Mobile recharge"]) {
      expect(items.map((i) => i.name)).toContain(name);
    }
    expect(items.every((i) => i.categoryId)).toBe(true);
  });
});

describe("savePayment (A4)", () => {
  it("saves amount, shop, app, note and items, and marks it tagged", async () => {
    const { db } = await fresh();
    const id = savePayment(
      db,
      {
        amountPaise: 2000,
        shopName: "  Umbika   Shahu ",
        upiApp: "navi",
        note: "evening",
        occurredAt: at("2026-11-27T20:15:00+05:30"),
        lines: [{ itemId: itemId(db, "Cigarettes"), amountPaise: 2000 }],
      },
      NOW,
    );
    const p = getPayment(db, id)!;
    expect(p).toMatchObject({
      amountPaise: 2000,
      upiApp: "navi",
      note: "evening",
      status: "tagged",
      kind: "spend",
      direction: "debit",
      shopName: "Umbika Shahu",
    });
    expect(p.lines.map((l) => [l.itemName, l.amountPaise, l.qty])).toEqual([["Cigarettes", 2000, 1]]);
  });

  it("reuses a shop by name in any case, and creates new items under Other", async () => {
    const { db } = await fresh();
    savePayment(db, { amountPaise: 1000, shopName: "Raju Tea", upiApp: "gpay", lines: [] }, NOW);
    const id = savePayment(
      db,
      {
        amountPaise: 1500,
        shopName: "raju tea",
        upiApp: "gpay",
        lines: [{ itemName: "Bun maska", amountPaise: 1500 }],
      },
      NOW,
    );
    const p = getPayment(db, id)!;
    expect(p.shopName).toBe("Raju Tea");
    expect(listItems(db).find((i) => i.name === "Bun maska")?.categoryName).toBe("Other");
  });

  it("saves a payment with no items as untagged", async () => {
    const { db } = await fresh();
    const id = savePayment(db, { amountPaise: 21200, shopName: "Ganesh Medical", upiApp: "phonepe", lines: [] }, NOW);
    expect(getPayment(db, id)!.status).toBe("untagged");
  });

  it("splits a payment across items with quantities, and refuses splits that don't add up", async () => {
    const { db } = await fresh();
    const id = savePayment(
      db,
      {
        amountPaise: 31200,
        shopName: "Zepto",
        upiApp: "phonepe",
        lines: [
          { itemName: "Snacks", amountPaise: 15000 },
          { itemId: itemId(db, "Milk"), qty: 2, amountPaise: 6200 },
          { itemName: "Delivery fee", amountPaise: 10000 },
        ],
      },
      NOW,
    );
    expect(getPayment(db, id)!.lines).toHaveLength(3);
    expect(() =>
      savePayment(
        db,
        {
          amountPaise: 10000,
          shopName: "Kirana",
          upiApp: "gpay",
          lines: [
            { itemName: "Milk", amountPaise: 6000 },
            { itemName: "Bread", amountPaise: 3000 },
          ],
        },
        NOW,
      ),
    ).toThrow(/add up/);
    // Nothing half-saved.
    expect(searchPaymentIds(db, "kirana")).toEqual([]);
  });

  it("rejects zero amounts, empty shops and future times (edge case 25)", async () => {
    const { db } = await fresh();
    const base = { amountPaise: 100, shopName: "X", upiApp: "gpay", lines: [] };
    expect(() => savePayment(db, { ...base, amountPaise: 0 }, NOW)).toThrow();
    expect(() => savePayment(db, { ...base, shopName: "   " }, NOW)).toThrow(/shop/i);
    expect(() => savePayment(db, { ...base, occurredAt: NOW + 60 * 60_000 }, NOW)).toThrow(/future/);
  });

  it("records cash payments (edge case 26)", async () => {
    const { db } = await fresh();
    const id = savePayment(db, { amountPaise: 5000, shopName: "Sabziwala", upiApp: "cash", lines: [] }, NOW);
    expect(getPayment(db, id)!.upiApp).toBe("cash");
  });
});

describe("shop memory and suggestions (A4, PRD C2)", () => {
  it("ranks items by what was chosen at this shop at this amount", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const cig = itemId(db, "Cigarettes");
    const pay = (amountPaise: number, item: number) =>
      savePayment(db, { amountPaise, shopName: "Tapri", upiApp: "navi", lines: [{ itemId: item, amountPaise }] }, NOW);
    pay(2000, chai);
    pay(2000, chai);
    pay(2000, chai);
    pay(4000, cig);
    pay(4000, cig);

    const shopId = getPayment(db, pay(2000, chai))!.shopId!;
    const at20 = suggestItems(db, shopId, 2000);
    expect(at20[0]).toMatchObject({ itemId: chai, preselect: true });
    const at40 = suggestItems(db, shopId, 4000);
    expect(at40[0].itemId).toBe(cig);
    expect(at40[0].preselect).toBe(false); // only 2 times at ₹40
  });

  it("pre-selects the top item after 3 tags at the shop, even at mixed amounts", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const pay = (amountPaise: number) =>
      savePayment(db, { amountPaise, shopName: "Tapri", upiApp: "gpay", lines: [{ itemId: chai, amountPaise }] }, NOW);
    pay(2000);
    const shopId = getPayment(db, pay(5000))!.shopId!;
    expect(suggestItems(db, shopId, 2000)[0].preselect).toBe(false); // 2 tags so far
    pay(2000);
    expect(suggestItems(db, shopId, 2000)[0]).toMatchObject({ itemId: chai, preselect: true });
  });
});

describe("updatePayment / deletePayment (A5)", () => {
  it("edits details and keeps item quantities", async () => {
    const { db } = await fresh();
    const milk = itemId(db, "Milk");
    const id = savePayment(
      db,
      { amountPaise: 6200, shopName: "Kirana", upiApp: "gpay", lines: [{ itemId: milk, qty: 2, amountPaise: 6200 }] },
      NOW,
    );
    updatePayment(
      db,
      id,
      {
        amountPaise: 6200,
        shopName: "Sharma Kirana",
        upiApp: "bhim",
        note: "fixed",
        occurredAt: at("2026-11-26T08:00:00+05:30"),
        lines: [{ itemId: milk, amountPaise: 6200 }],
      },
      NOW,
    );
    const p = getPayment(db, id)!;
    expect(p).toMatchObject({ shopName: "Sharma Kirana", upiApp: "bhim", note: "fixed" });
    expect(p.lines[0].qty).toBe(2);
  });

  it("rejects an edit that doesn't add up and changes nothing", async () => {
    const { db } = await fresh();
    const id = savePayment(
      db,
      { amountPaise: 5000, shopName: "A", upiApp: "gpay", lines: [{ itemName: "Milk", amountPaise: 5000 }] },
      NOW,
    );
    expect(() =>
      updatePayment(
        db,
        id,
        { amountPaise: 5000, shopName: "A", upiApp: "gpay", lines: [{ itemName: "Milk", amountPaise: 100 }] },
        NOW,
      ),
    ).toThrow(/add up/);
    expect(getPayment(db, id)!.lines[0].amountPaise).toBe(5000);
  });

  it("deletes the payment, its items and its search entry", async () => {
    const { db, raw } = await fresh();
    const id = savePayment(
      db,
      { amountPaise: 2500, shopName: "Delete Me", upiApp: "gpay", lines: [{ itemName: "Chai", amountPaise: 2500 }] },
      NOW,
    );
    deletePayment(db, id);
    expect(getPayment(db, id)).toBeUndefined();
    expect(raw.exec("select count(*) from item_line")[0].values[0][0]).toBe(0);
    expect(searchPaymentIds(db, "delete")).toEqual([]);
  });
});

describe("rename, merge, archive keep history (A7, edge case 19)", () => {
  it("renaming an item updates past payments and search", async () => {
    const { db } = await fresh();
    const id = savePayment(
      db,
      { amountPaise: 3000, shopName: "Kirana", upiApp: "gpay", lines: [{ itemName: "Milk", amountPaise: 3000 }] },
      NOW,
    );
    renameItem(db, itemId(db, "Milk"), "Milk (500 ml)");
    expect(getPayment(db, id)!.lines[0].itemName).toBe("Milk (500 ml)");
    expect(searchPaymentIds(db, "500")).toEqual([id]);
    expect(() => renameItem(db, itemId(db, "Chai"), "milk (500 ML)")).toThrow(/already/);
  });

  it("merging moves every payment and shop-memory count to the kept item", async () => {
    const { db } = await fresh();
    const a = savePayment(
      db,
      { amountPaise: 2000, shopName: "Tapri", upiApp: "gpay", lines: [{ itemName: "Chai", amountPaise: 2000 }] },
      NOW,
    );
    const b = savePayment(
      db,
      {
        amountPaise: 2000,
        shopName: "Tapri",
        upiApp: "gpay",
        lines: [{ itemName: "Cutting chai", amountPaise: 2000 }],
      },
      NOW,
    );
    const before = monthSummary(db, NOW).thisMonthPaise;
    mergeItems(db, itemId(db, "Cutting chai"), itemId(db, "Chai"));
    expect(listItems(db).some((i) => i.name === "Cutting chai")).toBe(false);
    expect(getPayment(db, a)!.lines[0].itemName).toBe("Chai");
    expect(getPayment(db, b)!.lines[0].itemName).toBe("Chai");
    const shopId = getPayment(db, a)!.shopId!;
    expect(suggestItems(db, shopId, 2000)[0]).toMatchObject({ itemId: itemId(db, "Chai"), timesChosen: 2 });
    expect(monthSummary(db, NOW).thisMonthPaise).toBe(before);
  });

  it("archived items keep their history but leave the picker", async () => {
    const { db } = await fresh();
    const id = savePayment(
      db,
      { amountPaise: 4000, shopName: "Paan", upiApp: "bhim", lines: [{ itemName: "Cigarettes", amountPaise: 4000 }] },
      NOW,
    );
    archiveItem(db, itemId(db, "Cigarettes"), true);
    expect(getPayment(db, id)!.lines[0].itemName).toBe("Cigarettes");
    expect(listItems(db, { includeArchived: false }).some((i) => i.name === "Cigarettes")).toBe(false);
  });
});

describe("search (A5)", () => {
  it("finds payments by shop, item or note, any case, by prefix", async () => {
    const { db } = await fresh();
    const zepto = savePayment(
      db,
      {
        amountPaise: 9000,
        shopName: "Zepto",
        upiApp: "phonepe",
        note: "Party snacks",
        lines: [{ itemName: "Snacks", amountPaise: 9000 }],
      },
      NOW,
    );
    const kirana = savePayment(
      db,
      { amountPaise: 3000, shopName: "Umbika Shahu", upiApp: "navi", lines: [{ itemName: "Milk", amountPaise: 3000 }] },
      NOW,
    );
    expect(searchPaymentIds(db, "zep")).toEqual([zepto]);
    expect(searchPaymentIds(db, "PARTY")).toEqual([zepto]);
    expect(searchPaymentIds(db, "umbika sha")).toEqual([kirana]);
    expect(searchPaymentIds(db, "milk")).toEqual([kirana]);
    expect(searchPaymentIds(db, '"; drop table payment; --')).toEqual([]);
  });

  it("returns in under 200 ms on 5,000 payments", async () => {
    const { db } = await fresh();
    const shops = Array.from({ length: 60 }, (_, i) => `Shop ${i} ${["Kirana", "Tapri", "Medical", "Store"][i % 4]}`);
    const items = ["Milk", "Chai", "Snacks", "Fuel", "Metro", "Groceries"];
    db.transaction((tx) => {
      for (let i = 0; i < 5000; i++) {
        savePayment(
          tx,
          {
            amountPaise: 1000 + (i % 97) * 100,
            shopName: shops[i % shops.length],
            upiApp: "gpay",
            occurredAt: NOW - i * 3_600_000,
            lines: [{ itemName: items[i % items.length], amountPaise: 1000 + (i % 97) * 100 }],
          },
          NOW,
        );
      }
    });
    const start = performance.now();
    const ids = searchPaymentIds(db, "medical");
    const ms = performance.now() - start;
    expect(ids.length).toBe(1250);
    expect(ms).toBeLessThan(200);

    // Home's numbers come from indexed aggregates, fast enough for a < 1 s open (A6).
    const t0 = performance.now();
    monthSummary(db, NOW);
    expect(performance.now() - t0).toBeLessThan(300);
  }, 60_000);
});

describe("monthSummary (A6)", () => {
  it("compares this month with last, counting only own spend", async () => {
    const { db } = await fresh();
    const add = (amountPaise: number, iso: string, item: string, extra: object = {}) =>
      savePayment(
        db,
        {
          amountPaise,
          shopName: "S",
          upiApp: "gpay",
          occurredAt: at(iso),
          lines: [{ itemName: item, amountPaise }],
          ...extra,
        },
        NOW,
      );
    add(3000, "2026-11-01T00:30:00+05:30", "Milk"); // 1 Nov just after IST midnight: this month
    add(4000, "2026-11-20T10:00:00+05:30", "Cigarettes");
    add(4000, "2026-11-21T10:00:00+05:30", "Cigarettes");
    add(10000, "2026-10-31T23:30:00+05:30", "Groceries"); // last month
    const transfer = add(50000, "2026-11-22T10:00:00+05:30", "Chai");
    db.run(
      // Phase C sets kinds through the UI; a non-spend kind must never count.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require("drizzle-orm").sql`update payment set kind = 'self_transfer' where id = ${transfer}`,
    );

    const s = monthSummary(db, NOW);
    expect(s.thisMonthPaise).toBe(11000);
    expect(s.lastMonthPaise).toBe(10000);
    expect(s.topItems.map((i) => [i.name, i.totalPaise, i.count])).toEqual([
      ["Cigarettes", 8000, 2],
      ["Milk", 3000, 1],
    ]);
    expect(s.topCategories[0]).toMatchObject({ name: "Habits", totalPaise: 8000 });
    expect(s.recent[0].id).toBe(transfer);
  });
});

describe("settings", () => {
  it("stores and reads small values, defaulting when unset", async () => {
    const { db } = await fresh();
    expect(getSetting(db, "onboarded", "no")).toBe("no");
    setSetting(db, "onboarded", "yes");
    setSetting(db, "onboarded", "yes");
    expect(getSetting(db, "onboarded", "no")).toBe("yes");
  });
});

describe("tagging (Tag sheet, UX-PRINCIPLES 2.1)", () => {
  async function untagged(db: Db, amountPaise: number, shopName: string) {
    return savePayment(db, { amountPaise, shopName, upiApp: "gpay", lines: [] }, NOW);
  }

  it("suggests at most 3, shop memory first, starter defaults for new shops", async () => {
    const { db } = await fresh();
    const id = await untagged(db, 2000, "New tea stall");
    const s = tagSuggestions(db, id);
    expect(s.map((x) => x.name)).toEqual(["Chai", "Cigarettes", "Snacks"]);
    const chai = itemId(db, "Chai");
    savePayment(
      db,
      {
        amountPaise: 2000,
        shopName: "Tapri",
        upiApp: "gpay",
        lines: [{ itemId: itemId(db, "Paan"), amountPaise: 2000 }],
      },
      NOW,
    );
    const at = await untagged(db, 2000, "Tapri");
    const t = tagSuggestions(db, at);
    expect(t).toHaveLength(3);
    expect(t[0].name).toBe("Paan");
    expect(new Set(t.map((x) => x.itemId)).size).toBe(3);
    expect(t.some((x) => x.itemId === chai)).toBe(true);
  });

  it("one tap tags and teaches shop memory; Undo puts it back", async () => {
    const { db } = await fresh();
    const id = await untagged(db, 3000, "Tapri");
    const cig = itemId(db, "Cigarettes");
    tagPayment(db, id, [cig], NOW);
    expect(getPayment(db, id)).toMatchObject({ status: "tagged", lines: [{ itemId: cig, amountPaise: 3000 }] });
    expect(countToTag(db)).toBe(0);
    const shopId = getPayment(db, id)!.shopId!;
    expect(suggestItems(db, shopId, 3000)[0]).toMatchObject({ itemId: cig, timesChosen: 1 });
    untagPayment(db, id, NOW);
    expect(getPayment(db, id)).toMatchObject({ status: "untagged", lines: [] });
    expect(suggestItems(db, shopId, 3000)[0]?.timesChosen ?? 0).toBe(0);
    expect(listToTag(db).map((p) => p.id)).toEqual([id]);
  });

  it("splits the total evenly across several items", async () => {
    const { db } = await fresh();
    const id = await untagged(db, 1001, "Kirana");
    tagPayment(db, id, [itemId(db, "Milk"), itemId(db, "Bread & eggs")], NOW);
    expect(
      getPayment(db, id)!
        .lines.map((l) => l.amountPaise)
        .sort(),
    ).toEqual([500, 501]);
  });
});

describe("SQLite payment filters and counts (DESIGN_RULES §7)", () => {
  it("filters by date range, status, categories multi-select, and min/max amount in SQL", async () => {
    const { db } = await fresh();
    const a = savePayment(
      db,
      {
        amountPaise: 2000,
        shopName: "Chai Point",
        upiApp: "gpay",
        occurredAt: at("2026-11-27T10:00:00+05:30"),
        lines: [{ itemId: itemId(db, "Chai"), amountPaise: 2000 }],
      },
      NOW,
    );
    const b = savePayment(
      db,
      {
        amountPaise: 15000,
        shopName: "Metro Station",
        upiApp: "phonepe",
        occurredAt: at("2026-11-15T10:00:00+05:30"),
        lines: [{ itemId: itemId(db, "Metro"), amountPaise: 15000 }],
      },
      NOW,
    );
    const c = savePayment(
      db,
      {
        amountPaise: 5000,
        shopName: "Local Kirana",
        upiApp: "gpay",
        occurredAt: at("2026-10-20T10:00:00+05:30"),
        lines: [],
      },
      NOW,
    );

    expect(countPayments(db, { status: "untagged" })).toBe(1);
    expect(listPayments(db, { status: "tagged" }).map((p) => p.id)).toEqual([a, b]);
    expect(
      listPayments(db, { from: at("2026-11-01T00:00:00+05:30"), to: at("2026-12-01T00:00:00+05:30") }).map((p) => p.id),
    ).toEqual([a, b]);
    expect(listPayments(db, { minPaise: 4000, maxPaise: 10000 }).map((p) => p.id)).toEqual([c]);
    const foodCat = listPayments(db, { categoryIds: [1, 3] });
    expect(foodCat.length).toBeGreaterThanOrEqual(1);
  });
});

describe("payment filters (DESIGN_RULES 7)", () => {
  it("filters by status, date range and amount in SQL", async () => {
    const { db } = await fresh();
    const a = savePayment(
      db,
      { amountPaise: 2000, shopName: "A", upiApp: "gpay", lines: [] },
      at("2026-11-02T10:00:00+05:30"),
    );
    const b = savePayment(
      db,
      { amountPaise: 50000, shopName: "B", upiApp: "gpay", lines: [{ itemName: "Milk", amountPaise: 50000 }] },
      at("2026-11-20T10:00:00+05:30"),
    );
    expect(listPayments(db, { status: "untagged" }).map((p) => p.id)).toEqual([a]);
    expect(listPayments(db, { status: "tagged" }).map((p) => p.id)).toEqual([b]);
    expect(listPayments(db, { from: at("2026-11-10T00:00:00+05:30") }).map((p) => p.id)).toEqual([b]);
    expect(listPayments(db, { maxPaise: 10000 }).map((p) => p.id)).toEqual([a]);
    expect(listPayments(db, { minPaise: 10000, to: at("2026-11-10T00:00:00+05:30") })).toEqual([]);
  });
});

describe("Phase C (skip, auto-tag rules, paid for someone else & owed-to-me)", () => {
  it("skips and unskips an untagged payment cleanly (C4)", async () => {
    const { db } = await fresh();
    const id = savePayment(db, { amountPaise: 4500, shopName: "Corner Shop", upiApp: "gpay", lines: [] }, NOW);
    expect(countToTag(db)).toBe(1);
    skipPayment(db, id, NOW);
    expect(countToTag(db)).toBe(0);
    expect(getPayment(db, id)?.status).toBe("ignored");
    unskipPayment(db, id, NOW);
    expect(countToTag(db)).toBe(1);
    expect(getPayment(db, id)?.status).toBe("untagged");
  });

  it("offers auto-tag rule after 5 picks and manages rule lifecycle (C3)", async () => {
    const { db } = await fresh();
    const milkId = itemId(db, "Milk");
    let lastShopId: number | null = null;
    for (let i = 0; i < 4; i++) {
      const pid = savePayment(
        db,
        { amountPaise: 6000, shopName: "Nandini Booth", upiApp: "gpay", lines: [] },
        NOW - i * 1000,
      );
      tagPayment(db, pid, [milkId], NOW);
      lastShopId = getPayment(db, pid)!.shopId;
    }
    expect(shouldOfferAutoRule(db, lastShopId, 6000, milkId)).toBe(false);

    const fifth = savePayment(db, { amountPaise: 6000, shopName: "Nandini Booth", upiApp: "gpay", lines: [] }, NOW);
    tagPayment(db, fifth, [milkId], NOW);
    expect(shouldOfferAutoRule(db, lastShopId, 6000, milkId)).toBe(true);

    const ruleId = createAutoRule(db, lastShopId!, 6000, milkId, NOW);
    expect(shouldOfferAutoRule(db, lastShopId, 6000, milkId)).toBe(false);
    expect(matchAutoRule(db, lastShopId, 6000)).toEqual({ id: ruleId, itemId: milkId });
    expect(listAutoRules(db)).toHaveLength(1);

    toggleAutoRule(db, ruleId, false);
    expect(matchAutoRule(db, lastShopId, 6000)).toBeNull();
    deleteAutoRule(db, ruleId);
    expect(listAutoRules(db)).toHaveLength(0);
  });

  it("tracks paid-for-other, group splits, and settles owed payments (C6)", async () => {
    const { db } = await fresh();
    const dinnerId = savePayment(
      db,
      { amountPaise: 100000, shopName: "Biryani House", upiApp: "gpay", lines: [], occurredAt: NOW },
      NOW,
    );
    markPaidForOther(db, dinnerId, { kind: "paid_for_other", personName: "Rahul", mySharePaise: 40000 }, NOW);
    // Own share remains spend of ₹400, while ₹600 is tracked as owed by Rahul
    expect(monthSummary(db, NOW).thisMonthPaise).toBe(40000);
    const owed = listOwedToMe(db);
    expect(owed.totalPaise).toBe(60000);
    expect(owed.rows[0]).toMatchObject({ kind: "paid_for_other", paidForName: "Rahul", amountPaise: 60000 });

    settleOwedPayment(db, owed.rows[0].id, NOW);
    expect(listOwedToMe(db).totalPaise).toBe(0);
    unsettleOwedPayment(db, owed.rows[0].id, NOW);
    expect(listOwedToMe(db).totalPaise).toBe(60000);
  });
});

describe("Phase E (item breakdowns, item detail, habit goals, monthly recap)", () => {
  it("computes breakdowns, item 6-month trend & shop prices, goals, and monthly recap", async () => {
    const { db } = await fresh();
    const milk = itemId(db, "Milk");
    const chai = itemId(db, "Chai");

    // Previous month spend (Oct 2026) — higher on Chai so Nov shows a drop
    savePayment(
      db,
      {
        amountPaise: 12000,
        shopName: "Chai Point",
        upiApp: "phonepe",
        occurredAt: at("2026-10-15T10:00:00+05:30"),
        lines: [{ itemId: chai, amountPaise: 12000, qty: 6 }],
      },
      NOW,
    );

    // Current month (Nov 2026)
    savePayment(
      db,
      {
        amountPaise: 6000,
        shopName: "Nandini",
        upiApp: "gpay",
        occurredAt: at("2026-11-10T08:00:00+05:30"),
        lines: [{ itemId: milk, amountPaise: 6000, qty: 2 }],
      },
      NOW,
    );
    savePayment(
      db,
      {
        amountPaise: 3200,
        shopName: "Corner Mart",
        upiApp: "gpay",
        occurredAt: at("2026-11-12T08:00:00+05:30"),
        lines: [{ itemId: milk, amountPaise: 3200, qty: 1 }],
      },
      NOW,
    );
    savePayment(
      db,
      {
        amountPaise: 4000,
        shopName: "Chai Point",
        upiApp: "phonepe",
        occurredAt: at("2026-11-14T16:00:00+05:30"),
        lines: [{ itemId: chai, amountPaise: 4000, qty: 2 }],
      },
      NOW,
    );

    expect(countTaggedPayments(db)).toBe(4);

    const b = itemBreakdowns(db, 0, NOW);
    expect(b.totalSpendPaise).toBe(13200);
    expect(b.byItem[0]).toMatchObject({ id: milk, totalPaise: 9200, count: 2, qty: 3 });
    expect(b.byCategory.map((c) => c.name)).toContain("Groceries");
    expect(b.byShop.map((s) => s.name)).toEqual(["Nandini", "Chai Point", "Corner Mart"]);
    expect(b.byApp).toEqual([
      { app: "gpay", totalPaise: 9200, count: 2 },
      { app: "phonepe", totalPaise: 4000, count: 1 },
    ]);

    const detail = itemDetail(db, milk, NOW)!;
    expect(detail.thisMonth).toEqual({ totalPaise: 9200, count: 2, qty: 3, avgPaise: 3067 });
    expect(detail.sixMonths).toHaveLength(6);
    expect(detail.sixMonths[5].totalPaise).toBe(9200);
    expect(detail.shops).toHaveLength(2);
    expect(detail.shops.find((s) => s.shopName === "Nandini")?.avgUnitPaise).toBe(3000);

    const gid = upsertGoal(db, { itemId: milk, limitPaise: 10000 }, NOW);
    const goals = listGoalsWithProgress(db, NOW);
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ id: gid, name: "Milk", spentPaise: 9200, limitPaise: 10000, count: 2 });
    deleteGoal(db, gid);
    expect(listGoalsWithProgress(db, NOW)).toHaveLength(0);

    const recap = monthlyRecap(db, 0, NOW);
    expect(recap.totalPaise).toBe(13200);
    expect(recap.prevTotalPaise).toBe(12000);
    expect(recap.biggestDrop).toMatchObject({ name: "Chai", savedPaise: 8000 });
  });
});

describe("Phase D (receipt candidate matching & exact sum attach)", () => {
  it("returns candidate payments prioritized by UPI ref & refuses mismatched line sums without rescaling", async () => {
    const { db } = await fresh();
    const p1 = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW - 10 * 60_000, lines: [] },
      NOW,
    );
    const candidates = findMatchingPaymentsForReceipt(db, 10900, "Zepto", null, NOW);
    expect(candidates.map((c) => c.id)).toEqual([p1]);

    // Mismatched total throws instead of silently scaling line prices
    expect(() =>
      attachReceiptToPayment(
        db,
        p1,
        [
          { name: "Milk", qty: 2, amountPaise: 5400 },
          { name: "Bread", qty: 1, amountPaise: 4000 },
        ],
        NOW,
      ),
    ).toThrow(InputError);

    attachReceiptToPayment(
      db,
      p1,
      [
        { name: "Milk", qty: 2, amountPaise: 5400 },
        { name: "Bread", qty: 1, amountPaise: 4000 },
        { name: "Delivery fee", qty: 1, amountPaise: 1500 },
      ],
      NOW,
    );
    const updated = getPayment(db, p1)!;
    expect(updated.status).toBe("tagged");
    expect(updated.lines).toHaveLength(3);
    expect(updated.lines.reduce((s, l) => s + l.amountPaise, 0)).toBe(10900);
  });

  it("saves discounted receipts verbatim with upiRef & share source, and matches upiRef strictly", async () => {
    const { db } = await fresh();
    // Unrelated payment with same ₹109 amount should not trigger exact upiRef duplicate check
    savePayment(
      db,
      { amountPaise: 10900, shopName: "Other Shop", upiApp: "gpay", occurredAt: NOW - 30 * 60_000, lines: [] },
      NOW,
    );
    expect(findPaymentByUpiRef(db, "512345678909")).toBeNull();

    const id = savePayment(
      db,
      {
        amountPaise: 10900,
        discountPaise: 1500,
        upiRef: "512345678909",
        source: "share",
        shopName: "Zepto",
        upiApp: "other",
        occurredAt: NOW,
        lines: [
          { itemName: "Milk", qty: 2, amountPaise: 5400 },
          { itemName: "Bread", qty: 1, amountPaise: 4500 },
          { itemName: "Delivery fee", qty: 1, amountPaise: 2500 },
        ],
      },
      NOW,
    );
    const saved = getPayment(db, id)!;
    expect(saved.source).toBe("share");
    expect(saved.upiRef).toBe("512345678909");
    expect(saved.discountPaise).toBe(1500);
    expect(saved.lines.reduce((s, l) => s + l.amountPaise, 0)).toBe(12400);
    expect(findPaymentByUpiRef(db, "512345678909")?.id).toBe(id);

    // Attaching discounted breakdown to an untagged SMS payment preserves verbatim prices + discount
    const pSms = savePayment(
      db,
      { amountPaise: 10900, shopName: "Blinkit", upiApp: "gpay", occurredAt: NOW - 5 * 60_000, lines: [] },
      NOW,
    );
    attachReceiptToPayment(
      db,
      pSms,
      [
        { name: "Eggs", qty: 1, amountPaise: 9000 },
        { name: "Delivery fee", qty: 1, amountPaise: 3400 },
      ],
      NOW,
      { discountPaise: 1500, upiRef: "512345678910" },
    );
    const attached = getPayment(db, pSms)!;
    expect(attached.discountPaise).toBe(1500);
    expect(attached.upiRef).toBe("512345678910");
    expect(attached.lines.reduce((s, l) => s + l.amountPaise, 0)).toBe(12400);
  });
});

describe("Step 3 Phase B (payment lifecycle & DB cascade integrity)", () => {
  it("preserves goals and auto-tag rules across mergeItems and mergeShops", async () => {
    const { db } = await fresh();
    const teaId = itemId(db, "Chai");
    const coffeeId = itemId(db, "Coffee");
    const p1 = savePayment(
      db,
      { amountPaise: 2000, shopName: "Stall A", upiApp: "gpay", lines: [{ itemId: teaId, amountPaise: 2000 }] },
      NOW - 1000,
    );
    const p2 = savePayment(
      db,
      { amountPaise: 3000, shopName: "Stall B", upiApp: "gpay", lines: [{ itemId: coffeeId, amountPaise: 3000 }] },
      NOW,
    );
    const shopA = getPayment(db, p1)!.shopId!;
    const shopB = getPayment(db, p2)!.shopId!;

    upsertGoal(db, { itemId: teaId, limitPaise: 50000 }, NOW);
    createAutoRule(db, shopA, 2000, teaId, NOW);
    expect(db.select().from(goal).all()).toHaveLength(1);
    expect(db.select().from(autoRule).all()).toHaveLength(1);

    // Merging Chai -> Coffee must move both goal and autoRule instead of cascading deletes
    mergeItems(db, teaId, coffeeId);
    expect(listItems(db).find((i) => i.id === teaId)).toBeUndefined();
    expect(db.select().from(goal).all()).toEqual([expect.objectContaining({ itemId: coffeeId, limitPaise: 50000 })]);
    expect(db.select().from(autoRule).all()).toEqual([
      expect.objectContaining({ shopId: shopA, amountPaise: 2000, itemId: coffeeId }),
    ]);

    // Merging Stall A -> Stall B must keep autoRule migrated to Stall B
    mergeShops(db, shopA, shopB);
    expect(listShopDetails(db).find((s) => s.id === shopA)).toBeUndefined();
    expect(db.select().from(autoRule).all()).toEqual([
      expect.objectContaining({ shopId: shopB, amountPaise: 2000, itemId: coffeeId }),
    ]);
    expect(listAutoRules(db)).toHaveLength(1);
  });

  it("enforces duplicate upiRef protection, cleans linked/peer/source references on delete, and keeps split status accurate", async () => {
    const { db } = await fresh();
    const id = savePayment(
      db,
      {
        amountPaise: 10900,
        discountPaise: 1500,
        upiRef: "512345678950",
        source: "share",
        shopName: "Zepto",
        upiApp: "gpay",
        lines: [
          { itemName: "Milk", amountPaise: 5400 },
          { itemName: "Bread", amountPaise: 7000 },
        ],
      },
      NOW - 10_000,
    );

    // Repository rejects duplicate debit creation with same UPI ref
    expect(() =>
      savePayment(
        db,
        { amountPaise: 10900, upiRef: "512345678950", shopName: "Zepto", upiApp: "gpay", lines: [] },
        NOW,
      ),
    ).toThrow(InputError);

    // Updating a discounted payment preserves explicit discountPaise and clears stale status cleanly
    updatePayment(
      db,
      id,
      {
        amountPaise: 10900,
        discountPaise: 1500,
        shopName: "Zepto",
        upiApp: "gpay",
        lines: [
          { itemName: "Milk", amountPaise: 6000 },
          { itemName: "Bread", amountPaise: 6400 },
        ],
      },
      NOW - 5000,
    );
    expect(getPayment(db, id)?.discountPaise).toBe(1500);

    // Splitting a multi-line payment resets own payment status to "untagged" cleanly
    markPaidForOther(db, id, { kind: "paid_for_other", personName: "Amit", mySharePaise: 5000 }, NOW - 3000);
    const ownAfterSplit = getPayment(db, id)!;
    const owedRow = listOwedToMe(db).rows[0];
    expect(ownAfterSplit.amountPaise).toBe(5000);
    expect(ownAfterSplit.discountPaise).toBe(0);
    expect(ownAfterSplit.status).toBe("untagged");
    expect(ownAfterSplit.lines).toHaveLength(0);
    expect(owedRow.linkedPaymentId).toBe(id);

    // Re-tagging clears discountPaise & autoRuleId
    tagPayment(db, id, [itemId(db, "Milk")], NOW - 2000);
    expect(getPayment(db, id)?.status).toBe("tagged");

    // Simulate peer & source_event pointing to `id`, then verify deletePayment cleans all references
    db.insert(sourceEvent)
      .values({
        type: "sms",
        sender: "AX-SBIUPI-S",
        receivedAt: NOW - 2000,
        rawText: "test",
        parserVersion: 3,
        status: "txn",
        dedupeHash: "hash-del-test",
        paymentId: id,
      })
      .run();
    const peerId = savePayment(db, { amountPaise: 5000, shopName: "Transfer", upiApp: "other", lines: [] }, NOW - 1000);
    db.update(payment).set({ transferPeerId: id }).where(eq(payment.id, peerId)).run();

    deletePayment(db, id);
    expect(getPayment(db, id)).toBeUndefined();
    expect(getPayment(db, owedRow.id)?.linkedPaymentId).toBeNull();
    expect(getPayment(db, peerId)?.transferPeerId).toBeNull();
    expect(db.select().from(sourceEvent).where(eq(sourceEvent.dedupeHash, "hash-del-test")).get()).toMatchObject({
      paymentId: null,
      status: "ignored",
      reason: "deleted_payment",
    });
    expect(monthSummary(db, NOW).thisMonthPaise).toBe(5000);
  });

  it("searches paidForName, upiRef, rawPayee & upiApp, paginates cleanly past 500 rows, and enforces item deletion bounds", async () => {
    const { db } = await fresh();
    const id1 = savePayment(
      db,
      {
        amountPaise: 25000,
        upiRef: "512345678960",
        shopName: "Cafe Mocha",
        upiApp: "phonepe",
        lines: [],
      },
      NOW - 2000,
    );
    markPaidForOther(db, id1, { kind: "paid_for_other", personName: "Vikram" }, NOW - 1500);

    expect(listPayments(db, { query: "Vikram" }).map((p) => p.id)).toEqual([id1]);
    expect(listPayments(db, { query: "512345678960" }).map((p) => p.id)).toEqual([id1]);
    expect(listPayments(db, { query: "phonepe" }).map((p) => p.id)).toEqual([id1]);

    // Item validation & safe unused item deletion
    expect(() => addItem(db, "x".repeat(61))).toThrow(InputError);
    const customId = addItem(db, "Protein Bar");
    const usedId = itemId(db, "Chai");
    savePayment(
      db,
      { amountPaise: 2000, shopName: "Stall", upiApp: "gpay", lines: [{ itemId: usedId, amountPaise: 2000 }] },
      NOW - 1000,
    );
    expect(() => deleteUnusedItem(db, usedId)).toThrow(InputError);
    deleteUnusedItem(db, customId);
    expect(listItems(db).find((i) => i.id === customId)).toBeUndefined();

    // Pagination past 500 rows with identical timestamps must be deterministic without gaps or duplicates
    const createdIds: number[] = [];
    db.transaction((tx) => {
      for (let i = 0; i < 550; i++) {
        createdIds.push(
          savePayment(tx, { amountPaise: 1000 + i, shopName: "Bulk Shop", upiApp: "gpay", lines: [] }, NOW),
        );
      }
    });
    expect(countPayments(db)).toBe(552);
    const page1 = listPayments(db, {}, 300, 0);
    const page2 = listPayments(db, {}, 300, 300);
    const combinedIds = [...page1, ...page2].map((p) => p.id);
    expect(combinedIds).toHaveLength(552);
    expect(new Set(combinedIds).size).toBe(552);
    // Same-ms rows sort by desc(id)
    expect(page1[0].id).toBe(createdIds[549]);
  });
});
