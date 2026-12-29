import { eq } from "drizzle-orm";
import { applyMigration, createTestDb, migrationFiles } from "./test-db";
import type { Db } from "./types";
import { autoRule, goal, itemLine, merchantLogo, payment, shop, shopItemStat, shopItemStatCredit, sourceEvent } from "./schema";
import { istDayKey, monthRange } from "../lib/days";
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
  earliestPaymentAt,
  paymentMonthOffsets,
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
  listDailySpendTotals,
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
  renameShop,
  resolveShop,
  savePayment,
  searchPaymentIds,
  seedStarter,
  setSetting,
  settleOwedPayment,
  shopQuickAmounts,
  shouldOfferAutoRule,
  skipPayment,
  suggestItems,
  tagPayment,
  tagSuggestions,
  toggleAutoRule,
  undoPaidForOtherSplit,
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
    for (const t of ["category", "item", "shop", "payment", "item_line", "shop_item_stat", "shop_item_stat_credit", "setting", "payment_fts"]) {
      expect(tables).toContain(t);
    }
    expect(raw.exec("select name from sqlite_master where type = 'index' and name = 'payment_idempotency_key_key'"))
      .toHaveLength(1);
  });

  it("adds the submission key to an existing database without changing payment data", async () => {
    const { db, raw } = await createTestDb({ throughMigration: "0007_brainy_mandarin.sql" });
    seedStarter(db);
    const shopId = resolveShop(db, "Migration check");
    const chaiId = itemId(db, "Chai");
    raw.run("insert into account (bank, last4, label) values ('Test Bank', '4321', 'Primary')");
    const accountId = Number(raw.exec("select last_insert_rowid()")[0].values[0][0]);
    const insertPayment = (amount: number, occurredAt: number, account: number | null = null) => {
      raw.run(
        `insert into payment
          (amount_paise, direction, occurred_at, shop_id, upi_app, account_id, status, kind, source, discount_paise, created_at, updated_at)
         values (?, 'debit', ?, ?, 'gpay', ?, 'tagged', 'spend', 'manual', 0, ?, ?)`,
        [amount, occurredAt, shopId, account, NOW, NOW],
      );
      return Number(raw.exec("select last_insert_rowid()")[0].values[0][0]);
    };
    const id = insertPayment(2000, NOW, accountId);
    const secondId = insertPayment(3500, NOW + 1000);
    raw.run("insert into item_line (payment_id, item_id, qty, amount_paise) values (?, ?, 2, 2000)", [id, chaiId]);
    raw.run("insert into item_line (payment_id, item_id, qty, amount_paise) values (?, ?, 1, 3500)", [secondId, chaiId]);
    const paymentsBefore = raw.exec("select * from payment order by id")[0].values;
    const linesBefore = raw.exec("select * from item_line order by id")[0].values;
    const paymentCountBefore = Number(raw.exec("select count(*) from payment")[0].values[0][0]);
    applyMigration(raw, "0008_cold_red_hulk.sql");
    const after = db.select().from(payment).where(eq(payment.id, id)).get();
    expect(after?.idempotencyKey).toBeNull();
    const migratedPayments = raw.exec("select * from payment order by id")[0].values;
    expect(migratedPayments.map((row) => row.slice(0, paymentsBefore[0].length))).toEqual(paymentsBefore);
    expect(migratedPayments.map((row) => row.at(-1))).toEqual([null, null]);
    expect(raw.exec("select * from item_line order by id")[0].values).toEqual(linesBefore);
    expect(Number(raw.exec("select count(*) from payment")[0].values[0][0])).toBe(paymentCountBefore);
    expect(Number(raw.exec("select count(*) from item_line")[0].values[0][0])).toBe(2);
    expect(raw.exec("select account_id from payment where id = " + id)[0].values[0][0]).toBe(accountId);
    expect(raw.exec("select name from sqlite_master where type = 'index' and name = 'payment_idempotency_key_key'")).toHaveLength(1);
    const idempotencyColumn = raw.exec("pragma table_info('payment')")[0].values.find((row) => row[1] === "idempotency_key");
    expect(idempotencyColumn?.[3]).toBe(0); // nullable

    // Old rows stay NULL, multiple new NULLs remain valid, and duplicate non-NULL keys fail.
    insertPayment(4100, NOW + 2000);
    insertPayment(4200, NOW + 3000);
    expect(raw.exec("select count(*) from payment where idempotency_key is null")[0].values[0][0]).toBe(4);
    raw.run("update payment set idempotency_key = '00000000-0000-4000-8000-000000000001' where id = ?", [id]);
    expect(() =>
      raw.run("update payment set idempotency_key = '00000000-0000-4000-8000-000000000001' where id = ?", [secondId]),
    ).toThrow();
    expect(raw.exec("select idempotency_key from payment where id = " + secondId)[0].values[0][0]).toBeNull();
  });

  it("applies 0008 and 0009 sequentially from pre-0008 with integrity checks and zero fabricated historical credits", async () => {
    const { db, raw } = await createTestDb({ throughMigration: "0007_brainy_mandarin.sql" });
    seedStarter(db);
    const shopId = resolveShop(db, "Legacy Shop");
    const chaiId = itemId(db, "Chai");
    raw.run(
      `insert into payment
        (amount_paise, direction, occurred_at, shop_id, upi_app, status, kind, source, discount_paise, created_at, updated_at)
       values (2000, 'debit', ?, ?, 'gpay', 'tagged', 'spend', 'manual', 0, ?, ?)`,
      [NOW - 5000, shopId, NOW - 5000, NOW - 5000],
    );
    const legacyId = Number(raw.exec("select last_insert_rowid()")[0].values[0][0]);
    raw.run("insert into item_line (payment_id, item_id, qty, amount_paise) values (?, ?, 1, 2000)", [legacyId, chaiId]);
    raw.run(
      "insert into shop_item_stat (shop_id, item_id, amount_bucket, times_chosen, last_chosen_at) values (?, ?, 2000, 3, ?)",
      [shopId, chaiId, NOW - 5000],
    );

    applyMigration(raw, "0008_cold_red_hulk.sql");
    applyMigration(raw, "0009_demonic_talkback.sql");

    expect(raw.exec("pragma integrity_check")[0].values).toEqual([["ok"]]);
    expect(raw.exec("pragma foreign_key_check")).toEqual([]);
    expect(db.select().from(shopItemStatCredit).all()).toEqual([]);

    // Deleting a pre-0009 legacy payment never invents attribution or decrements legacy stats
    deletePayment(db, legacyId);
    expect(db.select().from(shopItemStat).all()).toMatchObject([
      { shopId, itemId: chaiId, amountBucket: 2000, timesChosen: 3 },
    ]);

    // Post-0009 manual save records attribution and revokes cleanly on delete
    const postId = savePayment(
      db,
      { amountPaise: 2000, shopName: "Legacy Shop", upiApp: "gpay", lines: [{ itemId: chaiId, amountPaise: 2000 }] },
      NOW,
    );
    expect(db.select().from(shopItemStat).all()).toMatchObject([
      { shopId, itemId: chaiId, amountBucket: 2000, timesChosen: 4 },
    ]);
    expect(db.select().from(shopItemStatCredit).all()).toEqual([
      { paymentId: postId, shopId, itemId: chaiId, amountBucket: 2000, credits: 1 },
    ]);
    deletePayment(db, postId);
    expect(db.select().from(shopItemStat).all()).toMatchObject([
      { shopId, itemId: chaiId, amountBucket: 2000, timesChosen: 3 },
    ]);
    expect(db.select().from(shopItemStatCredit).all()).toEqual([]);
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
  it("returns the original payment for a retried submission key without repeating side effects", async () => {
    const { db, raw } = await fresh();
    const input = {
      amountPaise: 2000,
      shopName: "Idempotent stall",
      upiApp: "gpay",
      idempotencyKey: "00000000-0000-4000-8000-000000000001",
      lines: [{ itemName: "Chai", amountPaise: 2000 }],
    };
    const id = savePayment(db, input, NOW);
    const before = {
      payments: db.select().from(payment).all(),
      lines: db.select().from(itemLine).all(),
      memory: db.select().from(shopItemStat).all(),
      search: raw.exec("select docid, body from payment_fts order by docid"),
    };

    expect(savePayment(db, input, NOW + 1000)).toBe(id);
    // Delayed retry >= 120s later with omitted occurredAt returns the original payment
    expect(savePayment(db, input, NOW + 125_000)).toBe(id);
    expect(() =>
      savePayment(
        db,
        { ...input, amountPaise: 9900, lines: [{ itemName: "Chai", amountPaise: 9900 }] },
        NOW + 125_000,
      ),
    ).toThrow(/already used/);
    expect(() =>
      savePayment(
        db,
        { ...input, amountPaise: 1, shopName: "Changed after submit", lines: [{ itemName: "", amountPaise: -1 }] },
        NOW + 1000,
      ),
    ).toThrow(InputError);
    expect({
      payments: db.select().from(payment).all(),
      lines: db.select().from(itemLine).all(),
      memory: db.select().from(shopItemStat).all(),
      search: raw.exec("select docid, body from payment_fts order by docid"),
    }).toEqual(before);

    // Delayed retry >= 120s later retaining an explicit submission timestamp succeeds,
    // while changing the explicit occurredAt with the same key is rejected
    const explicitKey = "00000000-0000-4000-8000-000000000011";
    const explicitId = savePayment(db, { ...input, idempotencyKey: explicitKey, occurredAt: NOW }, NOW);
    expect(savePayment(db, { ...input, idempotencyKey: explicitKey, occurredAt: NOW }, NOW + 180_000)).toBe(
      explicitId,
    );
    expect(() =>
      savePayment(
        db,
        { ...input, idempotencyKey: explicitKey, occurredAt: NOW - 86_400_000 },
        NOW + 180_000,
      ),
    ).toThrow(/already used/);
  });

  it("treats a new submission key as an intentional duplicate action", async () => {
    const { db } = await fresh();
    const base = { amountPaise: 2000, shopName: "Repeat stall", upiApp: "gpay", lines: [{ itemName: "Chai", amountPaise: 2000 }] };
    const first = savePayment(db, { ...base, idempotencyKey: "00000000-0000-4000-8000-000000000002" }, NOW);
    const second = savePayment(db, { ...base, idempotencyKey: "00000000-0000-4000-8000-000000000003" }, NOW + 1);
    expect(second).not.toBe(first);
    expect(db.select().from(payment).all()).toHaveLength(2);
    expect(db.select().from(shopItemStat).all()[0].timesChosen).toBe(2);
  });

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
    expect(at20[0]).toMatchObject({ itemId: chai, preselect: false });
    expect(shopQuickAmounts(db, shopId)).toEqual([2000, 4000]);
    const at40 = suggestItems(db, shopId, 4000);
    expect(at40[0].itemId).toBe(cig);
    expect(at40[0].preselect).toBe(false); // only 2 times at ₹40
  });

  it("requires five exact picks and ignores other totals in the same amount bucket", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const pay = (amountPaise: number) =>
      savePayment(db, { amountPaise, shopName: "Tapri", upiApp: "gpay", lines: [{ itemId: chai, amountPaise }] }, NOW);
    pay(2000);
    const shopId = getPayment(db, pay(5000))!.shopId!;
    expect(suggestItems(db, shopId, 2000)[0].preselect).toBe(false); // 2 tags so far
    pay(2000);
    pay(2000);
    pay(2000);
    pay(2050);
    expect(suggestItems(db, shopId, 2000)[0].preselect).toBe(false);
    pay(2000);
    expect(suggestItems(db, shopId, null)[0].preselect).toBe(false);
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

  it("preserves custom allocations and unlinked receipt lines when editing", async () => {
    const { db } = await fresh();
    const milk = itemId(db, "Milk");
    const bread = addItem(db, "Bread");
    const id = savePayment(
      db,
      {
        amountPaise: 10000,
        shopName: "Receipt shop",
        upiApp: "gpay",
        lines: [
          { itemId: milk, qty: 2, amountPaise: 2500 },
          { itemId: bread, qty: 1, amountPaise: 3000 },
          { unlinked: true, qty: 3, amountPaise: 4500 },
        ],
      },
      NOW,
    );
    const before = db.select().from(itemLine).where(eq(itemLine.paymentId, id)).all();
    expect(before.map(({ itemId, qty, amountPaise }) => ({ itemId, qty, amountPaise }))).toEqual([
      { itemId: milk, qty: 2, amountPaise: 2500 },
      { itemId: bread, qty: 1, amountPaise: 3000 },
      { itemId: null, qty: 3, amountPaise: 4500 },
    ]);

    updatePayment(
      db,
      id,
      {
        amountPaise: 10000,
        shopName: "Receipt shop",
        upiApp: "gpay",
        lines: [
          { itemId: milk, qty: 2, amountPaise: 2500 },
          { itemId: bread, qty: 1, amountPaise: 3000 },
          { unlinked: true, qty: 3, amountPaise: 4500 },
        ],
      },
      NOW + 1000,
    );
    const after = db.select().from(itemLine).where(eq(itemLine.paymentId, id)).all();
    expect(after.map(({ itemId, qty, amountPaise }) => ({ itemId, qty, amountPaise }))).toEqual(
      before.map(({ itemId, qty, amountPaise }) => ({ itemId, qty, amountPaise })),
    );
    expect(getPayment(db, id)?.status).toBe("tagged");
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
  it("rejects a shop rename collision without changing either shop or its payments", async () => {
    const { db } = await fresh();
    const first = savePayment(db, { amountPaise: 1000, shopName: "First shop", upiApp: "gpay", lines: [] }, NOW);
    const second = savePayment(db, { amountPaise: 2000, shopName: "Second shop", upiApp: "gpay", lines: [] }, NOW);
    const beforeShops = listShopDetails(db);
    const beforePayments = [getPayment(db, first), getPayment(db, second)];

    expect(() => renameShop(db, getPayment(db, first)!.shopId!, "Second shop")).toThrow(/already exists/);
    expect(listShopDetails(db)).toEqual(beforeShops);
    expect([getPayment(db, first), getPayment(db, second)]).toEqual(beforePayments);
  });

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

  it("keeps the target goal limit when item merges collide", async () => {
    const { db } = await fresh();
    const sourceItemId = itemId(db, "Chai");
    const targetItemId = itemId(db, "Coffee");
    const sourcePayment = savePayment(
      db,
      { amountPaise: 2000, shopName: "Tea shop", upiApp: "gpay", lines: [{ itemId: sourceItemId, amountPaise: 2000 }] },
      NOW,
    );
    const targetPayment = savePayment(
      db,
      { amountPaise: 3000, shopName: "Coffee shop", upiApp: "gpay", lines: [{ itemId: targetItemId, amountPaise: 3000 }] },
      NOW,
    );
    upsertGoal(db, { itemId: sourceItemId, limitPaise: 50000, limitCount: 20 }, NOW);
    const targetGoalId = upsertGoal(db, { itemId: targetItemId, limitPaise: 30000, limitCount: 10 }, NOW);
    const beforeSpend = monthSummary(db, NOW).thisMonthPaise;

    mergeItems(db, sourceItemId, targetItemId);

    expect(db.select().from(goal).all()).toEqual([
      expect.objectContaining({ id: targetGoalId, itemId: targetItemId, limitPaise: 30000, limitCount: 10 }),
    ]);
    expect(getPayment(db, sourcePayment)?.lines[0]).toMatchObject({ itemId: targetItemId, amountPaise: 2000 });
    expect(getPayment(db, targetPayment)?.lines[0]).toMatchObject({ itemId: targetItemId, amountPaise: 3000 });
    expect(monthSummary(db, NOW).thisMonthPaise).toBe(beforeSpend);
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
  it("finds the earliest recorded payment for period-picker bounds", async () => {
    const { db } = await fresh();
    expect(earliestPaymentAt(db)).toBeNull();
    const earliest = at("2025-12-31T23:59:00+05:30");
    savePayment(db, { amountPaise: 1000, shopName: "Old", upiApp: "gpay", occurredAt: earliest, lines: [] }, NOW);
    savePayment(db, { amountPaise: 1000, shopName: "New", upiApp: "gpay", occurredAt: NOW, lines: [] }, NOW);
    expect(earliestPaymentAt(db)).toBe(earliest);
    expect(paymentMonthOffsets(db, NOW)).toEqual([-11, 0]);
  });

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
    add(10000, "2026-10-28T09:00:00+05:30", "Groceries"); // last month, through the comparable day/time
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

  it("compares a current month only through the same IST time on the prior month day", async () => {
    const { db } = await fresh();
    savePayment(
      db,
      { amountPaise: 10_000, shopName: "Before cutoff", upiApp: "gpay", occurredAt: at("2026-10-28T09:59:00+05:30"), lines: [] },
      NOW,
    );
    savePayment(
      db,
      { amountPaise: 20_000, shopName: "After cutoff", upiApp: "gpay", occurredAt: at("2026-10-28T10:01:00+05:30"), lines: [] },
      NOW,
    );

    expect(monthSummary(db, NOW).lastMonthPaise).toBe(10_000);
  });

  it("allocates receipt discounts so item, category, goal, and trend totals match net spend", async () => {
    const { db } = await fresh();
    savePayment(
      db,
      {
        amountPaise: 10_000,
        discountPaise: 1_000,
        shopName: "Discount shop",
        upiApp: "gpay",
        occurredAt: NOW,
        lines: [
          { itemName: "Milk", amountPaise: 6_000 },
          { itemName: "Cigarettes", amountPaise: 5_000 },
        ],
      },
      NOW,
    );

    const summary = monthSummary(db, NOW);
    expect(summary.thisMonthPaise).toBe(10_000);
    expect(summary.receivedPaise).toBe(0);
    expect(summary.topItems.map(({ name, totalPaise }) => [name, totalPaise])).toEqual([
      ["Milk", 5_455],
      ["Cigarettes", 4_545],
    ]);
    expect(summary.topCategories.reduce((sum, row) => sum + row.totalPaise, 0)).toBe(10_000);

    const milk = listItems(db).find((entry) => entry.name === "Milk")!;
    upsertGoal(db, { itemId: milk.id, limitPaise: 20_000 }, NOW);
    expect(listGoalsWithProgress(db, NOW)[0]?.spentPaise).toBe(5_455);
    expect(itemDetail(db, milk.id, NOW)?.thisMonth.totalPaise).toBe(5_455);
    expect(itemBreakdowns(db, 0, NOW).byItem.reduce((sum, row) => sum + row.totalPaise, 0)).toBe(10_000);
  });

  it("subtracts refund credits from monthly spend, reports received total, and supports monthOffset", async () => {
    const { db } = await fresh();
    savePayment(
      db,
      {
        amountPaise: 50_000,
        shopName: "Mart",
        upiApp: "gpay",
        occurredAt: at("2026-11-10T10:00:00+05:30"),
        lines: [{ itemName: "Groceries", amountPaise: 50_000 }],
      },
      NOW,
    );
    const refundId = savePayment(
      db,
      {
        amountPaise: 12_000,
        shopName: "Mart",
        upiApp: "gpay",
        occurredAt: at("2026-11-12T10:00:00+05:30"),
        lines: [],
      },
      NOW,
    );
    const friendId = savePayment(
      db,
      {
        amountPaise: 20_000,
        shopName: "Friend",
        upiApp: "gpay",
        occurredAt: at("2026-11-15T10:00:00+05:30"),
        lines: [],
      },
      NOW,
    );
    // Mark incoming credits directly as bank SMS capture does.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { sql: rawSql } = require("drizzle-orm");
    db.run(rawSql`update payment set direction = 'credit', kind = 'refund' where id = ${refundId}`);
    db.run(rawSql`update payment set direction = 'credit', kind = 'reimbursable' where id = ${friendId}`);
    savePayment(
      db,
      {
        amountPaise: 30_000,
        shopName: "Old Shop",
        upiApp: "gpay",
        occurredAt: at("2026-10-05T10:00:00+05:30"),
        lines: [],
      },
      NOW,
    );

    const nov = monthSummary(db, NOW, 0);
    expect(nov.thisMonthPaise).toBe(38_000);
    expect(nov.lastMonthPaise).toBe(30_000);
    expect(nov.receivedPaise).toBe(32_000);
    expect(nov.refundPaise).toBe(12_000);

    const oct = monthSummary(db, NOW, -1);
    expect(oct.thisMonthPaise).toBe(30_000);
    expect(oct.lastMonthPaise).toBe(0);
    expect(oct.recent).toHaveLength(1);
  });

  it("allocates a linked split refund to own spend in proportion to the original split", async () => {
    const { db } = await fresh();
    const purchaseId = savePayment(
      db,
      { amountPaise: 10_000, shopName: "Market", upiApp: "gpay", occurredAt: NOW, lines: [] },
      NOW,
    );
    markPaidForOther(db, purchaseId, { kind: "paid_for_other", personName: "Asha", mySharePaise: 4_000 }, NOW);
    const refundId = savePayment(
      db,
      { amountPaise: 2_501, shopName: "Market", upiApp: "gpay", occurredAt: NOW, lines: [] },
      NOW,
    );
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { sql: rawSql } = require("drizzle-orm");
    db.run(rawSql`update payment set direction = 'credit', kind = 'refund', linked_payment_id = ${purchaseId} where id = ${refundId}`);

    const summary = monthSummary(db, NOW);
    // floor(2,501 × 4,000 ÷ 10,000) = 1,000 paise allocated to own share.
    expect(summary.thisMonthPaise).toBe(3_000);
    expect(summary.refundPaise).toBe(1_000);
    expect(summary.receivedPaise).toBe(2_501);
  });

  it("flags when monthly refunds exceed own spending while keeping the displayed total at zero", async () => {
    const { db } = await fresh();
    savePayment(db, { amountPaise: 10_000, shopName: "Market", upiApp: "gpay", occurredAt: NOW, lines: [] }, NOW);
    const refundId = savePayment(db, { amountPaise: 12_000, shopName: "Market", upiApp: "gpay", occurredAt: NOW, lines: [] }, NOW);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { sql: rawSql } = require("drizzle-orm");
    db.run(rawSql`update payment set direction = 'credit', kind = 'refund' where id = ${refundId}`);

    expect(monthSummary(db, NOW)).toMatchObject({ thisMonthPaise: 0, refundsExceedSpend: true });
  });
});

describe("payment history day totals", () => {
  it("shows the full filtered day total even when the visible history is paged", async () => {
    const { db } = await fresh();
    const rows = Array.from({ length: 151 }, (_, index) => ({
      amountPaise: 1000,
      occurredAt: NOW - index,
      createdAt: NOW,
      updatedAt: NOW,
    }));
    for (let offset = 0; offset < rows.length; offset += 100) {
      db.insert(payment).values(rows.slice(offset, offset + 100)).run();
    }
    db.insert(payment)
      .values({
        amountPaise: 50_000,
        direction: "debit",
        kind: "self_transfer",
        occurredAt: NOW,
        createdAt: NOW,
        updatedAt: NOW,
      })
      .run();

    expect(listPayments(db, {}, 150)).toHaveLength(150);
    expect(listDailySpendTotals(db)[istDayKey(NOW)]).toBe(151_000);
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

  it("offers auto-tag rule after 10 exact picks and manages rule lifecycle (C3)", async () => {
    const { db } = await fresh();
    const milkId = itemId(db, "Milk");
    let lastShopId: number | null = null;
    for (let i = 0; i < 9; i++) {
      const pid = savePayment(
        db,
        { amountPaise: 6000, shopName: "Nandini Booth", upiApp: "gpay", lines: [] },
        NOW - i * 1000,
      );
      tagPayment(db, pid, [milkId], NOW);
      lastShopId = getPayment(db, pid)!.shopId;
    }
    expect(shouldOfferAutoRule(db, lastShopId, 6000, milkId)).toBe(false);

    const tenth = savePayment(db, { amountPaise: 6000, shopName: "Nandini Booth", upiApp: "gpay", lines: [] }, NOW);
    tagPayment(db, tenth, [milkId], NOW);
    expect(shouldOfferAutoRule(db, lastShopId, 6050, milkId)).toBe(false);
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
    expect(getPayment(db, dinnerId)!.amountPaise + owed.rows[0].amountPaise).toBe(100000);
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
    const october = monthRange(NOW, -1);
    const historical = itemDetail(db, chai, october.from)!;
    expect(historical.thisMonth.totalPaise).toBe(12000);
    expect(historical.sixMonths[5].totalPaise).toBe(12000);
    expect(listPayments(db, { itemId: chai, ...october }, 4).map((p) => p.amountPaise)).toEqual([12000]);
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
  it("returns amount/time candidates & refuses mismatched line sums without rescaling", async () => {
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

  it("ranks an exact UPI reference ahead of amount/time candidates", async () => {
    const { db } = await fresh();
    const amountTimeCandidate = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW - 10 * 60_000, lines: [] },
      NOW,
    );
    const exactReferenceCandidate = savePayment(
      db,
      {
        amountPaise: 5000,
        upiRef: "512345678901",
        shopName: "Other shop",
        upiApp: "gpay",
        occurredAt: NOW - 48 * 60 * 60_000,
        lines: [],
      },
      NOW,
    );

    const candidates = findMatchingPaymentsForReceipt(db, 10900, "Zepto", "512345678901", NOW);

    expect(candidates.map((candidate) => candidate.id)).toEqual([exactReferenceCandidate, amountTimeCandidate]);
  });

  it("includes payments just inside and at the 24-hour boundary, but excludes one just outside", async () => {
    const { db } = await fresh();
    const windowMs = 24 * 60 * 60_000;
    const justInside = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW - windowMs + 1, lines: [] },
      NOW,
    );
    const atBoundary = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW - windowMs, lines: [] },
      NOW,
    );
    const justOutside = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW - windowMs - 1, lines: [] },
      NOW,
    );

    const candidateIds = findMatchingPaymentsForReceipt(db, 10900, "Zepto", null, NOW).map((candidate) => candidate.id);

    expect(candidateIds).toContain(justInside);
    expect(candidateIds).toContain(atBoundary);
    expect(candidateIds).not.toContain(justOutside);
  });

  it("rejects mismatched attachment totals without changing the existing payment or lines", async () => {
    const { db } = await fresh();
    const paymentId = savePayment(
      db,
      {
        amountPaise: 10000,
        shopName: "Zepto",
        upiApp: "gpay",
        occurredAt: NOW,
        lines: [{ itemName: "Original item", qty: 1, amountPaise: 10000 }],
      },
      NOW,
    );
    const beforePayment = getPayment(db, paymentId);
    const beforePaymentCount = db.select().from(payment).all().length;
    const beforeLines = db.select().from(itemLine).all();

    expect(() =>
      attachReceiptToPayment(db, paymentId, [{ name: "Incorrect item", qty: 1, amountPaise: 9900 }], NOW + 1),
    ).toThrow(InputError);

    expect(getPayment(db, paymentId)).toEqual(beforePayment);
    expect(db.select().from(payment).all()).toHaveLength(beforePaymentCount);
    expect(db.select().from(itemLine).all()).toEqual(beforeLines);
  });

  it("attaches receipt lines to the selected payment without creating another payment", async () => {
    const { db } = await fresh();
    const paymentId = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW, lines: [] },
      NOW,
    );
    const beforePaymentCount = db.select().from(payment).all().length;

    attachReceiptToPayment(
      db,
      paymentId,
      [
        { name: "Milk", qty: 2, amountPaise: 5400 },
        { name: "Bread", qty: 1, amountPaise: 4000 },
        { name: "Delivery fee", qty: 1, amountPaise: 1500 },
      ],
      NOW + 1,
    );

    expect(db.select().from(payment).all()).toHaveLength(beforePaymentCount);
    expect(getPayment(db, paymentId)?.lines).toHaveLength(3);
    expect(getPayment(db, paymentId)?.lines.reduce((sum, line) => sum + line.amountPaise, 0)).toBe(10900);
  });

  it("repeated attachment replaces prior lines instead of appending duplicates", async () => {
    const { db } = await fresh();
    const paymentId = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW, lines: [] },
      NOW,
    );
    const paymentCount = db.select().from(payment).all().length;

    attachReceiptToPayment(
      db,
      paymentId,
      [
        { name: "Milk", qty: 2, amountPaise: 5400 },
        { name: "Bread", qty: 1, amountPaise: 5500 },
      ],
      NOW + 1,
    );
    attachReceiptToPayment(db, paymentId, [{ name: "Corrected basket", qty: 3, amountPaise: 10900 }], NOW + 2);

    const saved = getPayment(db, paymentId)!;
    expect(db.select().from(payment).all()).toHaveLength(paymentCount);
    expect(saved.lines).toHaveLength(1);
    expect(saved.lines[0]).toMatchObject({ itemName: "Corrected basket", qty: 3, amountPaise: 10900 });
  });

  it("keeps payment and line counts stable when a receipt save is retried with the same key", async () => {
    const { db } = await fresh();
    const input = {
      amountPaise: 10900,
      shopName: "Zepto",
      upiApp: "other",
      source: "share" as const,
      occurredAt: NOW,
      idempotencyKey: "00000000-0000-4000-8000-000000000021",
      lines: [
        { itemName: "Milk", qty: 2, amountPaise: 5400 },
        { itemName: "Bread", qty: 1, amountPaise: 5500 },
      ],
    };
    const firstId = savePayment(db, input, NOW);
    const paymentCount = db.select().from(payment).all().length;
    const lineCount = db.select().from(itemLine).all().length;

    const retriedId = savePayment(db, input, NOW + 125_000);

    expect(retriedId).toBe(firstId);
    expect(db.select().from(payment).all()).toHaveLength(paymentCount);
    expect(db.select().from(itemLine).all()).toHaveLength(lineCount);
  });

  it("returns multiple legitimate payments with the same amount and nearby timestamps", async () => {
    const { db } = await fresh();
    const first = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW - 2 * 60_000, lines: [] },
      NOW,
    );
    const second = savePayment(
      db,
      { amountPaise: 10900, shopName: "Zepto", upiApp: "gpay", occurredAt: NOW - 60_000, lines: [] },
      NOW,
    );

    const candidateIds = findMatchingPaymentsForReceipt(db, 10900, "Zepto", null, NOW).map((candidate) => candidate.id);

    expect(candidateIds).toEqual([second, first]);
    expect(db.select().from(payment).all()).toHaveLength(2);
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

  it("resolves shop merge collisions and remaps rule references and merchant metadata", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const milk = itemId(db, "Milk");
    const sourcePayment = savePayment(
      db,
      { amountPaise: 2000, shopName: "Legacy shop", upiApp: "gpay", lines: [{ itemId: chai, amountPaise: 2000 }] },
      NOW,
    );
    const targetPayment = savePayment(
      db,
      { amountPaise: 2000, shopName: "Primary shop", upiApp: "gpay", lines: [{ itemId: milk, amountPaise: 2000 }] },
      NOW,
    );
    const sourceShopId = getPayment(db, sourcePayment)!.shopId!;
    const targetShopId = getPayment(db, targetPayment)!.shopId!;
    const sourceRuleId = createAutoRule(db, sourceShopId, 2000, chai, NOW);
    const targetRuleId = createAutoRule(db, targetShopId, 2000, milk, NOW);
    db.update(payment).set({ autoRuleId: sourceRuleId }).where(eq(payment.id, sourcePayment)).run();
    db.update(payment).set({ autoRuleId: targetRuleId }).where(eq(payment.id, targetPayment)).run();
    db.update(shop)
      .set({
        aliases: ["Old legacy alias"],
        upiIds: ["legacy@upi"],
        merchantKind: "business",
        verifiedDomain: "legacy.example",
        resolutionConfidence: 0.9,
        resolutionSource: "bundled",
      })
      .where(eq(shop.id, sourceShopId))
      .run();
    db.update(shop)
      .set({ aliases: ["Preferred alias"], merchantKind: "unknown", resolutionConfidence: 0 })
      .where(eq(shop.id, targetShopId))
      .run();
    db.insert(merchantLogo)
      .values({
        shopId: sourceShopId,
        status: "resolved",
        provider: "favicon",
        localPath: "legacy-logo.png",
        contentHash: "legacy-hash",
        mimeType: "image/png",
        width: 64,
        height: 48,
        confidence: 0.95,
        attempts: 2,
        lastCheckedAt: NOW - 1000,
        updatedAt: NOW,
      })
      .onConflictDoUpdate({
        target: merchantLogo.shopId,
        set: {
          status: "resolved",
          provider: "favicon",
          localPath: "legacy-logo.png",
          contentHash: "legacy-hash",
          mimeType: "image/png",
          width: 64,
          height: 48,
          confidence: 0.95,
          attempts: 2,
          lastCheckedAt: NOW - 1000,
          updatedAt: NOW,
        },
      })
      .run();
    db.insert(merchantLogo)
      .values({ shopId: targetShopId, status: "pending", confidence: 0, attempts: 1, updatedAt: NOW })
      .onConflictDoUpdate({
        target: merchantLogo.shopId,
        set: { status: "pending", confidence: 0, attempts: 1, updatedAt: NOW },
      })
      .run();
    const before = {
      payments: db.select().from(payment).all(),
      rules: db.select().from(autoRule).all(),
      aliases: db.select().from(shop).where(eq(shop.id, sourceShopId)).get(),
      sourceLogo: db.select().from(merchantLogo).where(eq(merchantLogo.shopId, sourceShopId)).get(),
    };

    mergeShops(db, sourceShopId, targetShopId);

    expect(db.select().from(payment).all()).toEqual(
      before.payments.map((p) => ({
        ...p,
        shopId: targetShopId,
        autoRuleId: p.id === sourcePayment ? targetRuleId : p.autoRuleId,
      })),
    );
    expect(db.select().from(autoRule).all()).toEqual([
      expect.objectContaining({ id: targetRuleId, shopId: targetShopId, itemId: milk, amountPaise: 2000 }),
    ]);
    expect(listShopDetails(db).find((s) => s.id === sourceShopId)).toBeUndefined();
    const target = db.select().from(shop).where(eq(shop.id, targetShopId)).get();
    expect(target).toMatchObject({
      displayName: "Primary shop",
      aliases: expect.arrayContaining(["Legacy shop", "Old legacy alias", "Preferred alias"]),
      upiIds: ["legacy@upi"],
      merchantKind: "business",
      verifiedDomain: "legacy.example",
      resolutionConfidence: 0.9,
      resolutionSource: "bundled",
      userConfirmed: true,
    });
    expect(db.select().from(merchantLogo).where(eq(merchantLogo.shopId, targetShopId)).get()).toMatchObject({
      status: "resolved",
      localPath: "legacy-logo.png",
      contentHash: "legacy-hash",
      mimeType: "image/png",
      width: 64,
      height: 48,
      attempts: 2,
    });
    expect(db.select().from(merchantLogo).where(eq(merchantLogo.shopId, sourceShopId)).get()).toBeUndefined();
    expect(before.rules).toHaveLength(2);
    expect(before.aliases?.displayName).toBe("Legacy shop");
    expect(before.sourceLogo?.localPath).toBe("legacy-logo.png");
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

    const otherPayment = savePayment(
      db,
      { amountPaise: 5000, shopName: "Other", upiApp: "gpay", lines: [] },
      NOW,
    );
    const beforeDuplicateAttach = {
      payment: db.select().from(payment).where(eq(payment.id, otherPayment)).get(),
      lines: db.select().from(itemLine).all(),
    };
    expect(() =>
      attachReceiptToPayment(
        db,
        otherPayment,
        [{ name: "Milk", qty: 1, amountPaise: 6500 }],
        NOW,
        { discountPaise: 1500, upiRef: "512345678950" },
      ),
    ).toThrow(/already recorded/);
    expect({
      payment: db.select().from(payment).where(eq(payment.id, otherPayment)).get(),
      lines: db.select().from(itemLine).all(),
    }).toEqual(beforeDuplicateAttach);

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

    // Itemised payments are rejected without changing their amount, discount or lines.
    const itemLinesBeforeSplit = getPayment(db, id)!.lines;
    expect(() => markPaidForOther(db, id, { kind: "paid_for_other", personName: "Amit", mySharePaise: 5000 }, NOW - 3000))
      .toThrow("Items stay as bought. Split a payment before tagging items.");
    const ownAfterSplit = getPayment(db, id)!;
    expect(ownAfterSplit.amountPaise).toBe(10900);
    expect(ownAfterSplit.discountPaise).toBe(1500);
    expect(ownAfterSplit.lines).toEqual(itemLinesBeforeSplit);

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
    expect(getPayment(db, peerId)?.transferPeerId).toBeNull();
    expect(db.select().from(sourceEvent).where(eq(sourceEvent.dedupeHash, "hash-del-test")).get()).toMatchObject({
      paymentId: null,
      status: "ignored",
      reason: "deleted_payment",
    });
    expect(monthSummary(db, NOW).thisMonthPaise).toBe(10000);
  });

  it("clears non-zero discount and non-null autoRuleId on tagPayment and guards receipt attachment metadata/upiRef conflicts", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const milk = itemId(db, "Milk");
    const targetId = savePayment(
      db,
      {
        amountPaise: 6000,
        discountPaise: 1000,
        upiRef: "512345678950",
        shopName: "Direct Retag Shop",
        upiApp: "gpay",
        lines: [{ itemId: chai, amountPaise: 7000 }],
      },
      NOW - 2500,
    );
    const retagShopId = getPayment(db, targetId)!.shopId!;
    const directRuleId = createAutoRule(db, retagShopId, 6000, chai, NOW - 2500);
    db.update(payment).set({ autoRuleId: directRuleId }).where(eq(payment.id, targetId)).run();
    expect(getPayment(db, targetId)).toMatchObject({ discountPaise: 1000, autoRuleId: directRuleId });

    tagPayment(db, targetId, [milk], NOW - 2000);
    expect(getPayment(db, targetId)).toMatchObject({
      status: "tagged",
      discountPaise: 0,
      autoRuleId: null,
      lines: [{ itemId: milk, amountPaise: 6000 }],
    });

    // Receipt attachment rejects conflicting UPI Ref on existing payment & preserves prior state
    expect(() =>
      attachReceiptToPayment(
        db,
        targetId,
        [{ name: "Milk", qty: 1, amountPaise: 6000 }],
        NOW - 1800,
        { upiRef: "999999999999" },
      ),
    ).toThrow(/different UPI Ref/);
    expect(getPayment(db, targetId)).toMatchObject({ upiRef: "512345678950", status: "tagged" });
  });

  it("keeps a surviving self-transfer classified as a self-transfer when its peer is deleted", async () => {
    const { db } = await fresh();
    const deleted = savePayment(db, { amountPaise: 5000, shopName: "Transfer out", upiApp: "other", lines: [] }, NOW);
    const survivor = savePayment(db, { amountPaise: 5000, shopName: "Transfer in", upiApp: "other", lines: [] }, NOW);
    db.update(payment)
      .set({ kind: "self_transfer", transferPeerId: survivor })
      .where(eq(payment.id, deleted))
      .run();
    db.update(payment)
      .set({ kind: "self_transfer", transferPeerId: deleted })
      .where(eq(payment.id, survivor))
      .run();

    deletePayment(db, deleted);
    expect(getPayment(db, survivor)).toMatchObject({ kind: "self_transfer", transferPeerId: null });
  });

  it("clears stale discount and autoRuleId on untagPayment and attachReceiptToPayment, clears references on deleteAutoRule, rejects 0-line discounts, keeps ignored status on split, and updates shop_item_stat on delete", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const milk = itemId(db, "Milk");

    // Zero-line orphaned discount is rejected at both save and update
    expect(() =>
      savePayment(
        db,
        { amountPaise: 5000, discountPaise: 500, shopName: "Zepto", upiApp: "other", lines: [] },
        NOW,
      ),
    ).toThrow(InputError);

    // 1. untagPayment clears discountPaise & autoRuleId while pruning zeroed shop_item_stat
    const discId = savePayment(
      db,
      {
        amountPaise: 10000,
        discountPaise: 1500,
        shopName: "Zepto",
        upiApp: "gpay",
        lines: [{ itemId: milk, amountPaise: 11500 }],
      },
      NOW - 5000,
    );
    const zeptoId = getPayment(db, discId)!.shopId!;
    const ruleId = createAutoRule(db, zeptoId, 10000, milk, NOW - 5000);
    db.update(payment).set({ autoRuleId: ruleId }).where(eq(payment.id, discId)).run();
    const beforeUntag = {
      payment: getPayment(db, discId),
      stats: db.select().from(shopItemStat).all(),
    };
    expect(beforeUntag.payment?.discountPaise).toBe(1500);
    expect(beforeUntag.payment?.autoRuleId).toBe(ruleId);
    expect(beforeUntag.stats).toHaveLength(1);

    untagPayment(db, discId, NOW - 4000);
    expect(getPayment(db, discId)).toMatchObject({
      status: "untagged",
      discountPaise: 0,
      autoRuleId: null,
      lines: [],
    });
    expect(db.select().from(shopItemStat).all()).toEqual([]);

    // 2. attachReceiptToPayment clears prior autoRuleId
    const autoId = savePayment(
      db,
      { amountPaise: 10000, shopName: "Zepto", upiApp: "gpay", lines: [] },
      NOW - 3500,
    );
    db.update(payment).set({ autoRuleId: ruleId, status: "tagged" }).where(eq(payment.id, autoId)).run();
    attachReceiptToPayment(
      db,
      autoId,
      [{ name: "Milk", qty: 1, amountPaise: 11000 }],
      NOW - 3000,
      { discountPaise: 1000 },
    );
    expect(getPayment(db, autoId)).toMatchObject({
      status: "tagged",
      discountPaise: 1000,
      autoRuleId: null,
    });

    // Updating a discounted payment to 0 lines with non-zero discount is rejected and leaves prior state untouched
    expect(() =>
      updatePayment(db, autoId, { amountPaise: 10000, discountPaise: 1000, shopName: "Zepto", upiApp: "gpay", lines: [] }, NOW),
    ).toThrow(InputError);
    expect(getPayment(db, autoId)?.discountPaise).toBe(1000);
    expect(getPayment(db, autoId)?.lines).toHaveLength(1);

    // 3. deleteAutoRule clears dangling payment.autoRuleId references
    const refId = savePayment(db, { amountPaise: 10000, shopName: "Zepto", upiApp: "gpay", lines: [{ itemId: milk, amountPaise: 10000 }] }, NOW - 2500);
    db.update(payment).set({ autoRuleId: ruleId }).where(eq(payment.id, refId)).run();
    deleteAutoRule(db, ruleId);
    expect(listAutoRules(db)).toHaveLength(0);
    expect(getPayment(db, refId)?.autoRuleId).toBeNull();
    expect(getPayment(db, refId)?.lines).toHaveLength(1);

    // 4. markPaidForOther preserves "ignored" status on 0-line or multi-line split
    const ignoredZero = savePayment(db, { amountPaise: 4000, shopName: "Cafe", upiApp: "gpay", lines: [] }, NOW - 2000);
    skipPayment(db, ignoredZero, NOW - 1900);
    markPaidForOther(db, ignoredZero, { kind: "paid_for_other", personName: "Riya", mySharePaise: 2000 }, NOW - 1800);
    expect(getPayment(db, ignoredZero)?.status).toBe("ignored");

    const ignoredMulti = savePayment(
      db,
      {
        amountPaise: 4000,
        shopName: "Cafe",
        upiApp: "gpay",
        lines: [
          { itemId: chai, amountPaise: 2000 },
          { itemId: milk, amountPaise: 2000 },
        ],
      },
      NOW - 1700,
    );
    skipPayment(db, ignoredMulti, NOW - 1600);
    expect(() => markPaidForOther(db, ignoredMulti, { kind: "reimbursable", personName: "Office", mySharePaise: 1500 }, NOW - 1500))
      .toThrow("Items stay as bought. Split a payment before tagging items.");
    expect(getPayment(db, ignoredMulti)).toMatchObject({ status: "ignored", amountPaise: 4000 });
    expect(getPayment(db, ignoredMulti)?.lines.map((line) => [line.itemId, line.amountPaise])).toEqual([[chai, 2000], [milk, 2000]]);

    // 5. deletePayment updates shop_item_stat for user-picked items while preserving auto-tagged counts
    const tapriId = resolveShop(db, "Tapri Mem");
    const m1 = savePayment(db, { amountPaise: 2000, shopName: "Tapri Mem", upiApp: "gpay", lines: [{ itemId: chai, amountPaise: 2000 }] }, NOW - 1000);
    const m2 = savePayment(db, { amountPaise: 2000, shopName: "Tapri Mem", upiApp: "gpay", lines: [{ itemId: chai, amountPaise: 2000 }] }, NOW - 900);
    const tapriRule = createAutoRule(db, tapriId, 2000, chai, NOW - 800);
    const autoTapri = savePayment(db, { amountPaise: 2000, shopName: "Tapri Mem", upiApp: "gpay", lines: [] }, NOW - 700);
    db.update(payment).set({ autoRuleId: tapriRule, status: "tagged" }).where(eq(payment.id, autoTapri)).run();
    db.insert(itemLine).values({ paymentId: autoTapri, itemId: chai, qty: 1, amountPaise: 2000 }).run();

    expect(suggestItems(db, tapriId, 2000)[0]?.timesChosen).toBe(2);
    // Deleting auto-tagged payment does not decrement user-picked count
    deletePayment(db, autoTapri);
    expect(suggestItems(db, tapriId, 2000)[0]?.timesChosen).toBe(2);
    // Deleting manual payments decrements accurately down to 0 and cleans shop_item_stat row
    deletePayment(db, m1);
    expect(suggestItems(db, tapriId, 2000)[0]?.timesChosen).toBe(1);
    deletePayment(db, m2);
    expect(db.select().from(shopItemStat).where(eq(shopItemStat.shopId, tapriId)).all()).toEqual([]);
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

  it("tracks exact per-payment shop_item_stat credits across auto-rule removal, receipt attach, edits, duplicate lines, repeated tagging, and merges", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const milk = itemId(db, "Milk");
    const coffee = itemId(db, "Coffee");
    const bread = addItem(db, "Bread");

    // 1. Auto-tagged payment -> deleteAutoRule -> deletePayment never decrements manual stats
    const stallId = resolveShop(db, "Corner Chai");
    for (let i = 0; i < 5; i++) {
      savePayment(
        db,
        { amountPaise: 2000, shopName: "Corner Chai", upiApp: "gpay", lines: [{ itemId: chai, amountPaise: 2000 }] },
        NOW - 10_000 + i,
      );
    }
    const ruleId = createAutoRule(db, stallId, 2000, chai, NOW - 9000);
    const autoId = savePayment(db, { amountPaise: 2000, shopName: "Corner Chai", upiApp: "gpay", lines: [] }, NOW - 8000);
    db.update(payment).set({ autoRuleId: ruleId, status: "tagged" }).where(eq(payment.id, autoId)).run();
    db.insert(itemLine).values({ paymentId: autoId, itemId: chai, qty: 1, amountPaise: 2000 }).run();

    deleteAutoRule(db, ruleId);
    expect(getPayment(db, autoId)?.autoRuleId).toBeNull();
    deletePayment(db, autoId);
    expect(suggestItems(db, stallId, 2000)[0]?.timesChosen).toBe(5);

    // 2. Untagged payment -> attachReceiptToPayment -> deletePayment preserves manual stats
    const zeptoId = resolveShop(db, "Zepto Credit");
    savePayment(
      db,
      { amountPaise: 10000, shopName: "Zepto Credit", upiApp: "gpay", lines: [{ itemId: milk, amountPaise: 10000 }] },
      NOW - 7000,
    );
    const unattachedId = savePayment(
      db,
      { amountPaise: 10000, shopName: "Zepto Credit", upiApp: "gpay", lines: [] },
      NOW - 6500,
    );
    attachReceiptToPayment(db, unattachedId, [{ name: "Milk", qty: 1, amountPaise: 10000 }], NOW - 6000);
    deletePayment(db, unattachedId);
    expect(suggestItems(db, zeptoId, 10000)[0]?.timesChosen).toBe(1);

    // 3. Editing shop, amount bucket, or items before deletion revokes exact original credits and skips uncredited edits
    const shopBId = resolveShop(db, "Roastery B");
    savePayment(
      db,
      { amountPaise: 50000, shopName: "Roastery B", upiApp: "gpay", lines: [{ itemId: coffee, amountPaise: 50000 }] },
      NOW - 5500,
    );
    const editedManual = savePayment(
      db,
      { amountPaise: 2000, shopName: "Stall A", upiApp: "gpay", lines: [{ itemId: chai, amountPaise: 2000 }] },
      NOW - 5000,
    );
    const shopAId = getPayment(db, editedManual)!.shopId!;
    updatePayment(
      db,
      editedManual,
      { amountPaise: 50000, shopName: "Roastery B", upiApp: "gpay", lines: [{ itemId: coffee, amountPaise: 50000 }] },
      NOW - 4500,
    );
    const editedUntagged = savePayment(db, { amountPaise: 2000, shopName: "Stall A", upiApp: "gpay", lines: [] }, NOW - 4400);
    updatePayment(
      db,
      editedUntagged,
      { amountPaise: 50000, shopName: "Roastery B", upiApp: "gpay", lines: [{ itemId: coffee, amountPaise: 50000 }] },
      NOW - 4300,
    );
    deletePayment(db, editedManual);
    deletePayment(db, editedUntagged);
    // Original Stall A stat was revoked cleanly; Roastery B's separate manual pick remains 1
    expect(db.select().from(shopItemStat).where(eq(shopItemStat.shopId, shopAId)).all()).toEqual([]);
    expect(suggestItems(db, shopBId, 50000)[0]?.timesChosen).toBe(1);

    // 4. Duplicate item lines & qty semantics + repeated deletion idempotency
    const dupLineId = savePayment(
      db,
      {
        amountPaise: 6000,
        shopName: "Dup Line Dairy",
        upiApp: "gpay",
        lines: [
          { itemId: milk, qty: 2, amountPaise: 3000 },
          { itemId: milk, qty: 1, amountPaise: 3000 },
        ],
      },
      NOW - 3500,
    );
    const dupDairyId = getPayment(db, dupLineId)!.shopId!;
    expect(suggestItems(db, dupDairyId, 6000)[0]?.timesChosen).toBe(2);
    expect(db.select().from(shopItemStatCredit).where(eq(shopItemStatCredit.paymentId, dupLineId)).all()).toEqual([
      { paymentId: dupLineId, shopId: dupDairyId, itemId: milk, amountBucket: 6000, credits: 2 },
    ]);
    deletePayment(db, dupLineId);
    deletePayment(db, dupLineId); // repeated deletion is a no-op
    expect(db.select().from(shopItemStat).where(eq(shopItemStat.shopId, dupDairyId)).all()).toEqual([]);

    // 5. Repeated tagPayment swaps credits without double counting
    const retagId = savePayment(db, { amountPaise: 4000, shopName: "Retag Cafe", upiApp: "gpay", lines: [] }, NOW - 3000);
    const retagShopId = getPayment(db, retagId)!.shopId!;
    tagPayment(db, retagId, [chai], NOW - 2900);
    tagPayment(db, retagId, [coffee], NOW - 2800);
    expect(suggestItems(db, retagShopId, 4000)).toMatchObject([{ itemId: coffee, timesChosen: 1 }]);
    deletePayment(db, retagId);
    expect(db.select().from(shopItemStat).where(eq(shopItemStat.shopId, retagShopId)).all()).toEqual([]);

    // 6. Item merge sums credits on same payment; shop merge moves credits without dropping counts
    const mergePayId = savePayment(
      db,
      {
        amountPaise: 8000,
        shopName: "Merge Mart Old",
        upiApp: "gpay",
        lines: [
          { itemId: bread, amountPaise: 4000 },
          { itemId: milk, amountPaise: 4000 },
        ],
      },
      NOW - 2000,
    );
    const mergeOldShop = getPayment(db, mergePayId)!.shopId!;
    const mergeNewShop = resolveShop(db, "Merge Mart New");
    mergeItems(db, bread, milk);
    mergeShops(db, mergeOldShop, mergeNewShop);
    expect(suggestItems(db, mergeNewShop, 8000)[0]).toMatchObject({ itemId: milk, timesChosen: 2 });
    deletePayment(db, mergePayId);
    expect(db.select().from(shopItemStat).where(eq(shopItemStat.shopId, mergeNewShop)).all()).toEqual([]);
    expect(db.select().from(shopItemStatCredit).where(eq(shopItemStatCredit.paymentId, mergePayId)).all()).toEqual([]);
  });

  it("supports multi-person splits with remainder, undoes splits cleanly, and preserves items/notes/category on edit", async () => {
    const { db } = await fresh();
    const chai = itemId(db, "Chai");
    const payId = savePayment(
      db,
      {
        amountPaise: 10000,
        shopName: "Cafe Tree",
        upiApp: "gpay",
        note: "Evening team chai",
        lines: [],
      },
      NOW,
    );

    const res = markPaidForOther(
      db,
      payId,
      {
        kind: "paid_for_other",
        personName: "Asha",
        mySharePaise: 3334,
        shares: [
          { personName: "Asha", amountPaise: 3333 },
          { personName: "Rohan", amountPaise: 3333 },
        ],
      },
      NOW,
    );
    expect(res.createdIds).toHaveLength(2);
    expect(getPayment(db, payId)?.amountPaise).toBe(3334);
    expect(listOwedToMe(db).totalPaise).toBe(6666);

    undoPaidForOtherSplit(db, payId, res.previousState, res.createdIds, NOW + 1000);
    expect(getPayment(db, payId)?.amountPaise).toBe(10000);
    expect(getPayment(db, payId)?.status).toBe("untagged");
    expect(listOwedToMe(db).totalPaise).toBe(0);

    // Itemized payment marked full owed keeps items, note, and category across edits
    const itemPay = savePayment(
      db,
      {
        amountPaise: 5000,
        shopName: "Tea House",
        upiApp: "gpay",
        note: "Group treat",
        lines: [{ itemId: chai, amountPaise: 5000, qty: 2 }],
      },
      NOW + 2000,
    );
    markPaidForOther(db, itemPay, { kind: "paid_for_other", personName: "Asha" }, NOW + 2100);
    updatePayment(
      db,
      itemPay,
      {
        amountPaise: 5000,
        shopName: "Tea House",
        upiApp: "phonepe",
        note: "Group treat edited",
        lines: [{ itemId: chai, amountPaise: 5000, qty: 2 }],
      },
      NOW + 2200,
    );
    const afterEdit = getPayment(db, itemPay)!;
    expect(afterEdit.kind).toBe("paid_for_other");
    expect(afterEdit.paidForName).toBe("Asha");
    expect(afterEdit.note).toBe("Group treat edited");
    expect(afterEdit.lines[0]?.itemName).toBe("Chai");
    expect(afterEdit.lines[0]?.categoryName).toBeTruthy();
  });

  it("tracks monthly delivery and handling fees separately from food delivery and tips", async () => {
    const { db } = await fresh();
    const deliveryFee = itemId(db, "Delivery fee");
    const tip = itemId(db, "Tip");
    const foodDelivery = itemId(db, "Food delivery");
    const milk = itemId(db, "Milk");

    savePayment(
      db,
      {
        amountPaise: 14000,
        discountPaise: 1000,
        shopName: "Zepto",
        upiApp: "gpay",
        source: "share",
        lines: [
          { itemId: milk, amountPaise: 10000 },
          { itemId: deliveryFee, amountPaise: 2500 },
          { itemName: "Handling fee", amountPaise: 1500 },
          { itemId: tip, amountPaise: 1000 },
        ],
      },
      NOW,
    );
    savePayment(
      db,
      {
        amountPaise: 25000,
        shopName: "Swiggy",
        upiApp: "gpay",
        lines: [{ itemId: foodDelivery, amountPaise: 25000 }],
      },
      NOW - 1000,
    );

    const breakdown = itemBreakdowns(db, 0, NOW);
    const recap = monthlyRecap(db, 0, NOW);
    // Gross lines = 15000, net paid = 14000 -> allocated delivery+handling = 14000 * 4000 / 15000 = 3733 paise
    expect(breakdown.deliveryHandlingPaise).toBe(3733);
    expect(recap.deliveryHandlingPaise).toBe(3733);
  });
});
