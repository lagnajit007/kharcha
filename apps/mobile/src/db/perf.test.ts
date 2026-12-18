import { createTestDb } from "./test-db";
import type { Db } from "./types";
import { payment, shop } from "./schema";
import {
  findMatchingPaymentsForReceipt,
  listOwedToMe,
  listPayments,
  listToTag,
  monthSummary,
  refreshSearch,
  seedStarter,
} from "./repo";
import { ingestMessages } from "../capture/ingest";
import { parseReceiptText } from "../capture/parse/receipt";

const BASE_NOW = Date.parse("2026-12-15T12:00:00+05:30");

function seedSyntheticPayments(db: Db, count: number) {
  const shops = [
    "Swiggy Instamart",
    "Zepto Now",
    "Blinkit",
    "Chai Point",
    "Metro Dairy",
    "Reliance Smart",
    "Zomato",
    "Local Kirana",
  ];
  const shopIds = shops.map((name) =>
    db
      .insert(shop)
      .values({ displayName: name, aliases: [] })
      .returning({ id: shop.id })
      .get().id,
  );

  const rows: (typeof payment.$inferInsert)[] = [];
  for (let i = 0; i < count; i++) {
    rows.push({
      direction: "debit",
      kind: "spend",
      amountPaise: ((i % 45) + 5) * 1000,
      discountPaise: 0,
      occurredAt: BASE_NOW - i * 180_000,
      source: i % 3 === 0 ? "manual" : "sms",
      status: i % 5 === 0 ? "untagged" : "tagged",
      shopId: shopIds[i % shopIds.length]!,
      upiRef: `6100${String(100000 + i)}`,
      upiApp: i % 2 === 0 ? "gpay" : "phonepe",
      note: i % 10 === 0 ? `Order #${i}` : null,
      createdAt: BASE_NOW,
      updatedAt: BASE_NOW,
    });
  }

  db.transaction(() => {
    const insertedIds: number[] = [];
    for (let i = 0; i < rows.length; i += 250) {
      const inserted = db
        .insert(payment)
        .values(rows.slice(i, i + 250))
        .returning({ id: payment.id })
        .all();
      for (const r of inserted) insertedIds.push(r.id);
    }
    refreshSearch(db, insertedIds);
  });
}

describe("Step 7 isolated synthetic benchmarks", () => {
  it("keeps Home, Search (<200ms), Receipt draft (<2s), and 1,000 SMS (<10s) fast on 5,000 payments", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    seedSyntheticPayments(db, 5_000);

    const tHome0 = performance.now();
    const summary = monthSummary(db, BASE_NOW, 0);
    const toTag = listToTag(db, 3);
    const owed = listOwedToMe(db);
    const recent = listPayments(db, {}, 10);
    const homeMs = performance.now() - tHome0;

    expect(summary.thisMonthPaise).toBeGreaterThan(0);
    expect(toTag.length).toBeLessThanOrEqual(3);
    expect(owed.rows).toBeDefined();
    expect(recent.length).toBe(10);
    expect(homeMs).toBeLessThan(1000);

    const tSearch0 = performance.now();
    const hits = listPayments(db, { query: "Swiggy" }, 100);
    const searchMs = performance.now() - tSearch0;
    expect(hits.length).toBeGreaterThan(0);
    expect(searchMs).toBeLessThan(200);

    const tReceipt0 = performance.now();
    const parsedReceipt = parseReceiptText(`
      Zepto Order Summary
      1x Amul Taaza Toned Milk ₹54
      2x Britannia Bread ₹90
      Handling Charge ₹10
      Total Paid ₹154
    `);
    const matches = findMatchingPaymentsForReceipt(
      db,
      parsedReceipt.grandTotalPaise ?? 15_400,
      parsedReceipt.shopName ?? "Zepto",
      parsedReceipt.upiRef,
      BASE_NOW,
    );
    const receiptMs = performance.now() - tReceipt0;
    expect(parsedReceipt.lines.length).toBe(2);
    expect(Array.isArray(matches)).toBe(true);
    expect(receiptMs).toBeLessThan(2000);

    const smsBatch = Array.from({ length: 1_000 }, (_, i) => ({
      id: i + 1,
      sender: "VM-HDFCBK",
      receivedAt: BASE_NOW + 60_000 + i * 10_000,
      body: `Spent Rs.${((i % 20) + 15).toFixed(2)} From HDFC Bank Card x1234 at MERCHANT${i % 40} Ref 7100${100000 + i}`,
    }));
    const tSms0 = performance.now();
    const stats = ingestMessages(db, smsBatch);
    const smsMs = performance.now() - tSms0;
    expect(stats.seen).toBe(1_000);
    expect(smsMs).toBeLessThan(10_000);
    // Log reproducible timing metrics for acceptance docs (synthetic data only).
    console.info("[BENCH 5K]", {
      homeMs: Math.round(homeMs),
      searchMs: Math.round(searchMs),
      receiptMs: Math.round(receiptMs),
      sms1000Ms: Math.round(smsMs),
    });
  });

  it("scales Home and Search within targets across 20,000 synthetic payments", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    seedSyntheticPayments(db, 20_000);

    const tHome0 = performance.now();
    const summary = monthSummary(db, BASE_NOW, 0);
    const toTag = listToTag(db, 3);
    const recent = listPayments(db, {}, 10);
    const home20kMs = performance.now() - tHome0;

    expect(summary.thisMonthPaise).toBeGreaterThan(0);
    expect(toTag.length).toBeLessThanOrEqual(3);
    expect(recent.length).toBe(10);
    expect(home20kMs).toBeLessThan(1000);

    const tSearch0 = performance.now();
    const hits = listPayments(db, { query: "Zepto" }, 100);
    const search20kMs = performance.now() - tSearch0;
    expect(hits.length).toBeGreaterThan(0);
    expect(search20kMs).toBeLessThan(200);
    console.info("[BENCH 20K]", { home20kMs: Math.round(home20kMs), search20kMs: Math.round(search20kMs) });
  });
});
