import { eq } from "drizzle-orm";
import { createTestDb } from "@/db/test-db";
import type { Db } from "@/db/types";
import { payment, shopItemStat, sourceEvent } from "@/db/schema";
import {
  confirmTransferPair,
  countUnrecognised,
  createAutoRule,
  dismissUnrecognised,
  getPayment,
  getSetting,
  listItems,
  listPayments,
  listShopDetails,
  listUnrecognised,
  markPaidForOther,
  matchingOwedForCredit,
  mergeShops,
  monthSummary,
  purgeMessageText,
  renameShop,
  resolveUnrecognised,
  restoreUnrecognised,
  savePayment,
  seedStarter,
} from "@/db/repo";
import {
  LAST_PROCESSED_ID_KEY,
  LAST_PROCESSED_KEY,
  ingestMessages,
  ingestNotifications,
  isTransactionalSender,
  reparseStored,
} from "./ingest";
import { PARSER_VERSION } from "./parse";
import sbi from "../../tests/sms-corpus/sbi.json";
import negative from "../../tests/sms-corpus/negative.json";

const T0 = Date.parse("2025-11-20T10:00:00+05:30");
const MIN = 60_000;

async function fresh() {
  const { db } = await createTestDb();
  seedStarter(db);
  return db;
}

/** An SBI UPI debit in the corpus layout. */
const sbiDebit = (amount: string, payee: string, ref: string, at = T0, acct = "9970") => ({
  sender: "AX-SBIUPI-S",
  receivedAt: at,
  body: `Dear UPI user A/C X${acct} debited by ${amount} on date 20Nov25 trf to ${payee} Refno ${ref} If not u? call-1800 -SBI`,
});
const sbiCredit = (amount: string, payer: string, ref: string, at = T0, acct = "9970") => ({
  sender: "AX-SBIUPI-S",
  receivedAt: at,
  body: `Dear SBI User, your A/c X${acct}-credited by Rs.${amount} on 20Nov25 transfer from ${payer} Ref No ${ref} -SBI`,
});
const payments = (db: Db) => db.select().from(payment).all();

describe("ingest (B2, B5, B6)", () => {
  it("turns the real corpus into one payment per payment SMS and nothing else", async () => {
    const db = await fresh();
    const stats = ingestMessages(db, [...sbi, ...negative]);
    expect(stats.seen).toBe(sbi.length + negative.length);
    expect(stats.created + stats.merged).toBe(sbi.length);
    expect(stats.ignored + stats.unrecognised).toBe(negative.length);
    expect(payments(db).every((p) => p.source === "sms" && p.status === "untagged")).toBe(true);
    expect(Number(getSetting(db, LAST_PROCESSED_KEY, "0"))).toBe(
      Math.max(...[...sbi, ...negative].map((m) => m.receivedAt)),
    );
  });

  it("ignores a message it has already seen", async () => {
    const db = await fresh();
    ingestMessages(db, sbi);
    const again = ingestMessages(db, sbi);
    expect(again).toMatchObject({ duplicates: sbi.length, created: 0, merged: 0 });
    expect(payments(db)).toHaveLength(sbi.length);
  });

  it("processes 1,000 SMS in under 10 seconds (B2)", async () => {
    const db = await fresh();
    const batch = Array.from({ length: 1000 }, (_, i) =>
      sbiDebit((10 + (i % 90)).toFixed(2), `SHOP ${i % 40}`, String(500000000000 + i), T0 - i * 7 * MIN),
    );
    const start = Date.now();
    const stats = ingestMessages(db, batch, { now: T0 });
    expect(Date.now() - start).toBeLessThan(10_000);
    expect(stats.created).toBe(1000);
    expect(listShopDetails(db).filter((s) => s.displayName.startsWith("Shop "))).toHaveLength(40);
  });

  it("#1 merges an SMS into the payment already added by hand without overwriting user fields", async () => {
    const db = await fresh();
    const manual = savePayment(
      db,
      {
        amountPaise: 2000,
        shopName: "Tea stall",
        upiApp: "gpay",
        note: "Morning masala chai",
        lines: [{ itemName: "Chai", amountPaise: 2000, qty: 1 }],
      },
      T0,
    );
    markPaidForOther(db, manual, { kind: "paid_for_other", personName: "Asha" }, T0);
    const stats = ingestMessages(db, [sbiDebit("20.00", "UMBIKA SHAHU", "512345670001", T0 + 3 * MIN)], { now: T0 });
    expect(stats).toMatchObject({ merged: 1, created: 0 });
    expect(payments(db)).toHaveLength(1);
    const merged = getPayment(db, manual)!;
    expect(merged).toMatchObject({
      upiRef: "512345670001",
      shopName: "Tea stall",
      note: "Morning masala chai",
      kind: "paid_for_other",
      paidForName: "Asha",
      source: "manual",
    });
    expect(merged.lines.map((l) => l.itemName)).toEqual(["Chai"]);
  });

  it("#2 keeps two identical ₹20 SMS a minute apart as two payments", async () => {
    const db = await fresh();
    ingestMessages(db, [
      sbiDebit("20.00", "TEA STALL", "512345670002", T0),
      sbiDebit("20.00", "TEA STALL", "512345670003", T0 + MIN),
    ]);
    expect(payments(db)).toHaveLength(2);
  });

  it("matches on the UPI ref first, even across sources", async () => {
    const db = await fresh();
    ingestMessages(db, [sbiDebit("20.00", "TEA STALL", "512345670004", T0)]);
    const stats = ingestMessages(db, [sbiDebit("20.00", "TEA STALL", "512345670004", T0 + 30 * MIN)], {
      type: "notification",
    });
    expect(stats.merged).toBe(1);
    expect(payments(db)).toHaveLength(1);
  });

  it("B4: merges UPI app notification into matching SMS without creating a duplicate", async () => {
    const db = await fresh();
    ingestMessages(db, [sbiDebit("20.00", "UMBIKA SHAHU", "512345670099", T0)]);
    const stats = ingestNotifications(db, [
      {
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Tea stall",
        text: "Paid ₹20",
        receivedAt: T0 + 20_000,
      },
    ]);
    expect(stats).toMatchObject({ seen: 1, merged: 1, created: 0 });
    expect(payments(db)).toHaveLength(1);
    expect(payments(db)[0]).toMatchObject({ upiApp: "gpay", upiRef: "512345670099" });

    // Re-draining same notification is idempotent
    const again = ingestNotifications(db, [
      {
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Tea stall",
        text: "Paid ₹20",
        receivedAt: T0 + 20_000,
      },
    ]);
    expect(again).toMatchObject({ duplicates: 1, created: 0, merged: 0 });
  });
});

describe("privacy", () => {
  it("never reads personal SMS from phone numbers", async () => {
    expect(isTransactionalSender("AX-SBIUPI-S")).toBe(true);
    expect(isTransactionalSender("VM-HDFCBK")).toBe(true);
    expect(isTransactionalSender("+919876543210")).toBe(false);
    expect(isTransactionalSender("98765 43210")).toBe(false);
    const db = await fresh();
    const stats = ingestMessages(db, [{ ...sbiDebit("20.00", "TEA", "512345670070"), sender: "+919876543210" }]);
    expect(stats).toMatchObject({ ignored: 1, created: 0 });
    expect(db.select().from(sourceEvent).all()).toHaveLength(0);
  });

  it("keeps message text only for payments and unrecognised messages", async () => {
    const db = await fresh();
    ingestMessages(db, [...sbi.slice(0, 3), ...negative.slice(0, 10)]);
    const events = db.select().from(sourceEvent).all();
    expect(events.filter((e) => e.status === "ignored").every((e) => e.rawText === null && e.reason)).toBe(true);
    expect(events.filter((e) => e.status === "txn").every((e) => e.rawText)).toBe(true);
  });
});

describe("shops (B8, edge 19)", () => {
  it("groups messy payee names into one shop with a readable name", async () => {
    const db = await fresh();
    ingestMessages(db, [
      sbiDebit("20.00", "UMBIKA SHAHU", "512345670010", T0),
      sbiDebit("25.00", "UMBIKA SHAHU", "512345670011", T0 + 60 * MIN),
    ]);
    const shops = listShopDetails(db).filter((s) => s.payments);
    expect(shops).toHaveLength(1);
    expect(shops[0]).toMatchObject({ displayName: "Umbika Shahu", aliases: ["UMBIKA SHAHU"], payments: 2 });
  });

  it("renaming keeps history and future SMS still find the shop", async () => {
    const db = await fresh();
    ingestMessages(db, [sbiDebit("20.00", "UMBIKA SHAHU", "512345670012", T0)]);
    const [s] = listShopDetails(db).filter((x) => x.payments);
    renameShop(db, s.id, "Tea stall");
    ingestMessages(db, [sbiDebit("20.00", "UMBIKA SHAHU", "512345670013", T0 + 60 * MIN)]);
    const after = listShopDetails(db).filter((x) => x.payments);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ displayName: "Tea stall", payments: 2 });
    expect(listPayments(db, { query: "tea" })).toHaveLength(2);
  });

  it("merging moves payments, names and shop memory", async () => {
    const db = await fresh();
    savePayment(
      db,
      { amountPaise: 2000, shopName: "Tea stall", upiApp: "gpay", lines: [{ itemName: "Chai", amountPaise: 2000 }] },
      T0 - 86_400_000,
    );
    ingestMessages(db, [sbiDebit("20.00", "UMBIKA SHAHU", "512345670014", T0)]);
    const shops = listShopDetails(db);
    const from = shops.find((x) => x.displayName === "Umbika Shahu")!;
    const into = shops.find((x) => x.displayName === "Tea stall")!;
    mergeShops(db, from.id, into.id);
    const merged = listShopDetails(db).find((x) => x.id === into.id)!;
    expect(merged.payments).toBe(2);
    // Matching ignores case, so the old name is kept once.
    expect(merged.aliases.map((a) => a.toLowerCase())).toEqual(["umbika shahu"]);
    expect(db.select().from(shopItemStat).where(eq(shopItemStat.shopId, into.id)).all()).toHaveLength(1);
    expect(listShopDetails(db).find((x) => x.id === from.id)).toBeUndefined();
  });
});

describe("kinds (B7, edges 4–6)", () => {
  it("#4 links a refund to the payment it gives back and leaves it out of spend", async () => {
    const db = await fresh();
    ingestMessages(db, [sbiDebit("120.00", "GREEN MART", "512345670020", T0 - 86_400_000)]);
    ingestMessages(db, [
      {
        sender: "AX-SBIUPI-S",
        receivedAt: T0,
        body: "Rs.120.00 credited to your A/c X9970 as refund of UPI txn Ref 512345670020",
      },
    ]);
    const refund = payments(db).find((p) => p.direction === "credit")!;
    const original = payments(db).find((p) => p.direction === "debit")!;
    expect(refund).toMatchObject({ kind: "refund", linkedPaymentId: original.id });
  });

  it("#5 suggests a move between own accounts, asks once per pair, then remembers", async () => {
    const db = await fresh();
    ingestMessages(db, [
      sbiDebit("5000.00", "SELF", "512345670030", T0, "9970"),
      sbiCredit("5000.00", "SELF", "512345670031", T0 + 2 * MIN, "4466"),
    ]);
    const [out, inn] = [
      payments(db).find((p) => p.direction === "debit")!,
      payments(db).find((p) => p.direction === "credit")!,
    ];
    expect(out).toMatchObject({ transferPeerId: inn.id, kind: "spend" });
    expect(monthSummary(db, T0).thisMonthPaise).toBe(500000); // still counted until confirmed

    confirmTransferPair(db, out.id, true);
    expect(getPayment(db, out.id)?.kind).toBe("self_transfer");
    expect(getPayment(db, inn.id)?.kind).toBe("self_transfer");
    expect(monthSummary(db, T0).thisMonthPaise).toBe(0);

    ingestMessages(db, [
      sbiDebit("3000.00", "SELF", "512345670032", T0 + 86_400_000, "9970"),
      sbiCredit("3000.00", "SELF", "512345670033", T0 + 86_400_000 + MIN, "4466"),
    ]);
    expect(
      payments(db)
        .filter((p) => p.amountPaise === 300000)
        .every((p) => p.kind === "self_transfer"),
    ).toBe(true);
  });

  it("#5 a 'No' unlinks the pair and stops suggesting that pair", async () => {
    const db = await fresh();
    ingestMessages(db, [
      sbiDebit("700.00", "X", "512345670040", T0, "9970"),
      sbiCredit("700.00", "Y", "512345670041", T0 + MIN, "4466"),
    ]);
    const out = payments(db).find((p) => p.direction === "debit")!;
    confirmTransferPair(db, out.id, false);
    expect(payments(db).every((p) => p.transferPeerId === null && p.kind === "spend")).toBe(true);
    ingestMessages(db, [
      sbiDebit("800.00", "X", "512345670042", T0 + 86_400_000, "9970"),
      sbiCredit("800.00", "Y", "512345670043", T0 + 86_400_000 + MIN, "4466"),
    ]);
    expect(payments(db).every((p) => p.transferPeerId === null)).toBe(true);
  });

  it("#6 a credit card bill payment is a transfer, not spend", async () => {
    const db = await fresh();
    ingestMessages(db, [
      {
        sender: "VM-HDFCBK-S",
        receivedAt: T0,
        body: "Payment of Rs 5,000.00 has been received towards your HDFC Bank Credit Card ending 5678. Thank you.",
      },
    ]);
    expect(payments(db)[0]).toMatchObject({ kind: "self_transfer", direction: "credit" });
  });
});

describe("unrecognised messages (B9, edge 8)", () => {
  const odd = { sender: "AX-SBIUPI-S", receivedAt: T0, body: "Your A/C X9970 has been debited. Ref 512345670050." };

  it("lists them, dismisses them, and purges stored text on request", async () => {
    const db = await fresh();
    ingestMessages(db, [odd, sbiDebit("20.00", "TEA", "512345670051")]);
    expect(countUnrecognised(db)).toBe(1);
    const [row] = listUnrecognised(db);
    expect(row.text).toContain("has been debited");
    dismissUnrecognised(db, row.id);
    expect(countUnrecognised(db)).toBe(0);
    purgeMessageText(db);
    expect(
      db
        .select()
        .from(sourceEvent)
        .all()
        .every((e) => e.rawText === null),
    ).toBe(true);
    expect(payments(db)).toHaveLength(1);
  });

  it("re-parses stored messages from older parser versions", async () => {
    const db = await fresh();
    db.insert(sourceEvent)
      .values({
        type: "sms",
        sender: "AX-SBIUPI-S",
        receivedAt: T0,
        rawText: sbiDebit("42.00", "NEW SHOP", "512345670060").body,
        parserVersion: PARSER_VERSION - 1,
        status: "unrecognised",
        dedupeHash: "old",
      })
      .run();
    expect(reparseStored(db)).toBe(1);
    expect(payments(db)[0]).toMatchObject({ amountPaise: 4200 });
    expect(countUnrecognised(db)).toBe(0);
  });

  it("resolves an unrecognised message when added by hand and restores it on undo", async () => {
    const db = await fresh();
    ingestMessages(db, [odd]);
    expect(countUnrecognised(db)).toBe(1);
    const [row] = listUnrecognised(db);
    const paymentId = savePayment(db, {
      amountPaise: 5000,
      shopName: "Chai Point",
      upiApp: "gpay",
      lines: [],
      occurredAt: T0,
    });
    resolveUnrecognised(db, row.id, paymentId);
    expect(countUnrecognised(db)).toBe(0);
    expect(listUnrecognised(db)).toHaveLength(0);

    const updated = db.select().from(sourceEvent).where(eq(sourceEvent.id, row.id)).get();
    expect(updated).toMatchObject({ status: "txn", reason: "manual", paymentId });

    restoreUnrecognised(db, row.id);
    expect(countUnrecognised(db)).toBe(1);
  });
});

describe("Phase C capture integration (auto-tag rule & owed credit match)", () => {
  it("applies matching auto-tag rule on SMS ingest and suggests owed settlement on credit", async () => {
    const db = await fresh();
    const milk = listItems(db).find((i) => i.name === "Milk")!;
    ingestMessages(db, [sbiDebit("60.00", "NANDINI MILK", "512345670070", T0 - 86_400_000)]);
    const first = payments(db)[0];
    createAutoRule(db, first.shopId!, 6000, milk.id, T0);

    const createdIds: number[] = [];
    ingestMessages(db, [sbiDebit("60.00", "NANDINI MILK", "512345670071", T0)], {
      onCreated: (id) => createdIds.push(id),
    });
    expect(createdIds).toHaveLength(1);
    const autoTagged = getPayment(db, createdIds[0])!;
    expect(autoTagged.status).toBe("tagged");
    expect(autoTagged.autoRuleId).not.toBeNull();
    expect(autoTagged.lines[0]?.itemId).toBe(milk.id);

    // Paid for Rahul earlier -> Rahul sends ₹500 back -> matchingOwedForCredit detects it (edge 14)
    const billId = savePayment(db, { amountPaise: 50000, shopName: "Cafe", upiApp: "gpay", lines: [] }, T0 - 3600_000);
    markPaidForOther(db, billId, { kind: "paid_for_other", personName: "Rahul" }, T0);
    ingestMessages(db, [sbiCredit("500.00", "RAHUL SHARMA", "512345670072", T0 + 1000)]);
    const incoming = payments(db).find((p) => p.direction === "credit")!;
    expect(matchingOwedForCredit(db, incoming.id).map((o) => o.id)).toEqual([billId]);
  });
});

describe("Phase B hardening (GPay ₹1, status transitions, bidirectional dedupe, extra banks)", () => {
  it("merges notification-first then delayed SMS cleanly without duplicates and keeps pending/failed out of spend", async () => {
    const db = await fresh();
    // Processing -> Failed/Pending never creates a spend record
    const pre = ingestNotifications(db, [
      {
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Processing",
        text: "Processing ₹1 payment to Rahul",
        receivedAt: T0,
      },
      {
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Payment failed",
        text: "₹1 payment failed",
        receivedAt: T0 + 1000,
      },
    ]);
    expect(pre).toMatchObject({ created: 0, ignored: 2 });
    expect(payments(db)).toHaveLength(0);
    expect(monthSummary(db, T0).thisMonthPaise).toBe(0);

    // Completed ₹1 GPay notification arrives first (with no account or upiRef)
    const first = ingestNotifications(db, [
      {
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Rahul",
        text: "Paid ₹1\nTap for reward",
        receivedAt: T0 + 5000,
      },
    ]);
    expect(first).toMatchObject({ created: 1 });
    expect(payments(db)).toHaveLength(1);
    expect(payments(db)[0]).toMatchObject({ source: "notification", upiApp: "gpay", amountPaise: 100 });

    // Delayed bank SMS arrives 2 minutes later and enriches the same row rather than duplicating it
    const mergedSms = ingestMessages(db, [
      { id: 42, ...sbiDebit("1.00", "RAHUL", "512345678920", T0 + 2 * MIN) },
    ]);
    expect(mergedSms).toMatchObject({ created: 0, merged: 1 });
    expect(payments(db)).toHaveLength(1);
    expect(payments(db)[0]).toMatchObject({
      amountPaise: 100,
      upiApp: "gpay",
      upiRef: "512345678920",
    });
    expect(payments(db)[0].accountId).not.toBeNull();
    expect(getSetting(db, LAST_PROCESSED_ID_KEY, "-1")).toBe("42");
  });

  it("recognizes additional Indian bank headers and singular Re 1 amounts", async () => {
    const db = await fresh();
    expect(isTransactionalSender("JM-MAHABK-S")).toBe(true);
    expect(isTransactionalSender("AX-SBI-UPI")).toBe(true);
    const res = ingestMessages(db, [
      {
        id: 77,
        sender: "JM-MAHABK-S",
        receivedAt: T0,
        body: "Your A/c XX4321 is debited by Re 1 on 02-12-26 via UPI Ref 512345678921",
      },
    ]);
    expect(res).toMatchObject({ created: 1, ignored: 0, unrecognised: 0 });
    expect(payments(db)[0]).toMatchObject({ amountPaise: 100, upiRef: "512345678921" });
  });
});
