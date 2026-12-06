import { eq } from "drizzle-orm";
import {
  deleteEverything,
  exportBackupSnapshot,
  exportPaymentsCsv,
  previewBackupSnapshotCounts,
  replaceConfirmMessage,
  restoreBackupSnapshot,
} from "./backup";
import { decryptBackupPayload, encryptBackupPayload } from "../lib/backup-crypto";
import { createTestDb } from "./test-db";
import { account, itemLine, merchantLogo, payment, shop, shopItemStat, shopItemStatCredit, sourceEvent } from "./schema";
import {
  countPayments,
  createAutoRule,
  deletePayment,
  getSetting,
  getPayment,
  listAutoRules,
  listGoalsWithProgress,
  listItems,
  listPayments,
  savePayment,
  seedStarter,
  setSetting,
  upsertGoal,
} from "./repo";

jest.mock("expo-crypto", () => jest.requireActual("../lib/expo-crypto-aes-test-mock"));
jest.setTimeout(60_000);

const V7_BACKUP_TABLES = {
  categories: "category",
  items: "item",
  shops: "shop",
  merchantAliases: "merchant_alias",
  accounts: "account",
  payments: "payment",
  itemLines: "item_line",
  shopItemStats: "shop_item_stat",
  autoRules: "auto_rule",
  goals: "goal",
  settings: "setting",
} as const;

function readV7BackupSnapshot(raw: Awaited<ReturnType<typeof createTestDb>>["raw"]) {
  const booleanColumns = new Set(["archived", "enabled", "user_confirmed"]);
  const jsonColumns = new Set(["aliases", "upi_ids"]);
  const tables = Object.fromEntries(
    Object.entries(V7_BACKUP_TABLES).map(([backupName, tableName]) => {
      const [result] = raw.exec(`select * from ${tableName} order by rowid`);
      if (!result) return [backupName, []];
      const rows = result.values.map((values) =>
        Object.fromEntries(
          result.columns.map((column, index) => {
            const camel = column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
            let value: unknown = values[index];
            if (value !== null && jsonColumns.has(column)) value = JSON.parse(String(value));
            if (value !== null && booleanColumns.has(column)) value = Boolean(value);
            return [camel, value];
          }),
        ),
      );
      return [backupName, rows];
    }),
  );
  return { app: "kharcha", schemaVersion: 1, exportedAt: NOW, tables };
}
const NOW = Date.parse("2026-11-28T10:00:00+05:30");

describe("backup, CSV export & wipe (Phase F)", () => {
  it("does not call database restore when authentication or decrypted JSON parsing fails", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    const before = exportBackupSnapshot(db, NOW);

    const runEncryptedReplace = async (envelope: string, password: string) => {
      const plaintext = await decryptBackupPayload(envelope, password);
      const snapshot = JSON.parse(plaintext) as unknown;
      return restoreBackupSnapshot(db, snapshot, "replace");
    };

    const validEnvelope = await encryptBackupPayload(JSON.stringify(before), "restore-test-password");
    await expect(runEncryptedReplace(validEnvelope, "incorrect-password")).rejects.toThrow(/Wrong password or damaged backup file/);
    expect(exportBackupSnapshot(db, NOW)).toEqual(before);

    const invalidJsonEnvelope = await encryptBackupPayload("not a JSON snapshot", "restore-test-password");
    await expect(runEncryptedReplace(invalidJsonEnvelope, "restore-test-password")).rejects.toThrow();
    expect(exportBackupSnapshot(db, NOW)).toEqual(before);
  });

  it("round-trips a linked split row and its settled amount through export, replace and repeated merge", async () => {
    const { db: source } = await createTestDb();
    seedStarter(source);
    const originalId = savePayment(source, {
      amountPaise: 8_000,
      shopName: "Split Cafe",
      upiApp: "gpay",
      lines: [],
    }, NOW);
    const owedId = savePayment(source, {
      amountPaise: 3_000,
      shopName: "Split Cafe",
      upiApp: "gpay",
      lines: [],
    }, NOW + 1);
    source.update(payment).set({
      kind: "paid_for_other",
      paidForName: "Asha",
      linkedPaymentId: originalId,
      settledAt: NOW + 2,
    }).where(eq(payment.id, owedId)).run();

    const snapshot = exportBackupSnapshot(source, NOW + 3);
    const { db: replaced } = await createTestDb();
    expect(restoreBackupSnapshot(replaced, snapshot, "replace")).toEqual({ insertedPayments: 2, skippedDuplicates: 0 });
    expect(getPayment(replaced, owedId)).toMatchObject({
      amountPaise: 3_000,
      kind: "paid_for_other",
      paidForName: "Asha",
      linkedPaymentId: originalId,
      settledAt: NOW + 2,
    });

    const { db: merged } = await createTestDb();
    expect(restoreBackupSnapshot(merged, snapshot, "merge")).toEqual({ insertedPayments: 2, skippedDuplicates: 0 });
    expect(restoreBackupSnapshot(merged, snapshot, "merge")).toEqual({ insertedPayments: 0, skippedDuplicates: 2 });
    expect(listPayments(merged)).toHaveLength(2);
    const mergedOwed = listPayments(merged).find((row) => row.kind === "paid_for_other")!;
    const mergedOriginal = listPayments(merged).find((row) => row.kind === "spend")!;
    expect(mergedOwed.linkedPaymentId).toBe(mergedOriginal.id);
    expect(mergedOwed.settledAt).toBe(NOW + 2);
  });

  it("restores an encrypted backup generated from the pre-0008 schema in replace and merge modes", async () => {
    const { db: legacyDb, raw } = await createTestDb({ throughMigration: "0007_brainy_mandarin.sql" });
    seedStarter(legacyDb);
    const milkId = listItems(legacyDb).find((row) => row.name === "Milk")!.id;
    const shopId = legacyDb
      .insert(shop)
      .values({ displayName: "Legacy dairy", aliases: ["Old dairy"], upiIds: ["legacy@upi"], merchantKind: "business" })
      .returning({ id: shop.id })
      .get().id;
    const accountId = legacyDb
      .insert(account)
      .values({ bank: "Legacy Bank", last4: "9087", label: "Salary account" })
      .returning({ id: account.id })
      .get().id;
    const ruleId = createAutoRule(legacyDb, shopId, 1000, milkId, NOW);
    const makePayment = (values: {
      amount: number;
      occurredAt: number;
      direction: "debit" | "credit";
      kind: "spend" | "refund" | "self_transfer";
      account?: number | null;
      upiRef?: string | null;
      discount?: number;
      linked?: number | null;
      peer?: number | null;
      rule?: number | null;
      status?: "untagged" | "tagged" | "ignored";
    }) => {
      raw.run(
        `insert into payment
          (amount_paise, direction, occurred_at, shop_id, upi_app, account_id, upi_ref, status, kind,
           paid_for_name, settled_at, note, source, linked_payment_id, transfer_peer_id, auto_rule_id,
           raw_payee, raw_upi_id, discount_paise, created_at, updated_at)
         values (?, ?, ?, ?, 'gpay', ?, ?, ?, ?, null, null, 'legacy fixture', 'manual', ?, ?, ?,
                 'Legacy dairy', 'legacy@upi', ?, ?, ?)`,
        [
          values.amount,
          values.direction,
          values.occurredAt,
          shopId,
          values.account ?? null,
          values.upiRef ?? null,
          values.status ?? "untagged",
          values.kind,
          values.linked ?? null,
          values.peer ?? null,
          values.rule ?? null,
          values.discount ?? 0,
          NOW,
          NOW,
        ],
      );
      return Number(raw.exec("select last_insert_rowid()")[0].values[0][0]);
    };

    const spendId = makePayment({
      amount: 1000,
      occurredAt: NOW,
      direction: "debit",
      kind: "spend",
      account: accountId,
      upiRef: "legacy-ref-0007",
      discount: 100,
      rule: ruleId,
      status: "tagged",
    });
    const refundId = makePayment({
      amount: 500,
      occurredAt: NOW + 1000,
      direction: "credit",
      kind: "refund",
      account: accountId,
      linked: spendId,
      rule: ruleId,
      status: "tagged",
    });
    const transferOutId = makePayment({
      amount: 2000,
      occurredAt: NOW + 2000,
      direction: "debit",
      kind: "self_transfer",
      account: accountId,
    });
    const transferInId = makePayment({
      amount: 2000,
      occurredAt: NOW + 3000,
      direction: "credit",
      kind: "self_transfer",
      account: accountId,
    });
    raw.run("update payment set transfer_peer_id = ? where id = ?", [transferInId, transferOutId]);
    raw.run("update payment set transfer_peer_id = ? where id = ?", [transferOutId, transferInId]);
    raw.run("insert into item_line (payment_id, item_id, qty, amount_paise) values (?, ?, 0.5, 1100)", [spendId, milkId]);
    raw.run("insert into item_line (payment_id, item_id, qty, amount_paise) values (?, ?, 2, 500)", [refundId, milkId]);
    raw.run("insert into shop_item_stat (shop_id, item_id, amount_bucket, times_chosen, last_chosen_at) values (?, ?, 2, 3, ?)", [shopId, milkId, NOW]);
    upsertGoal(legacyDb, { itemId: milkId, limitPaise: 50000, limitCount: 20 }, NOW);
    raw.run("insert into setting (key, value) values ('legacy.setting', 'kept')");

    const legacySnapshot = readV7BackupSnapshot(raw);
    const envelope = await encryptBackupPayload(JSON.stringify(legacySnapshot), "legacy-fixture-password");
    const decodedSnapshot = JSON.parse(await decryptBackupPayload(envelope, "legacy-fixture-password"));
    const paymentRows = legacySnapshot.tables.payments as Record<string, unknown>[];
    expect(paymentRows.every((row) => !("idempotencyKey" in row))).toBe(true);

    const { db: replacedDb } = await createTestDb();
    expect(restoreBackupSnapshot(replacedDb, decodedSnapshot, "replace")).toEqual({
      insertedPayments: 4,
      skippedDuplicates: 0,
    });
    expect(countPayments(replacedDb)).toBe(4);
    expect(getPayment(replacedDb, spendId)).toMatchObject({
      amountPaise: 1000,
      discountPaise: 100,
      lines: [{ itemName: "Milk", qty: 0.5, amountPaise: 1100 }],
    });
    expect(
      replacedDb.select({ accountId: payment.accountId, idempotencyKey: payment.idempotencyKey }).from(payment).where(eq(payment.id, spendId)).get(),
    ).toEqual({ accountId, idempotencyKey: null });
    expect(getPayment(replacedDb, refundId)).toMatchObject({ linkedPaymentId: spendId, autoRuleId: ruleId });
    expect(replacedDb.select({ accountId: payment.accountId }).from(payment).where(eq(payment.id, refundId)).get()?.accountId).toBe(accountId);
    expect(getPayment(replacedDb, transferOutId)?.transferPeerId).toBe(transferInId);
    expect(getPayment(replacedDb, transferInId)?.transferPeerId).toBe(transferOutId);
    expect(listAutoRules(replacedDb)).toHaveLength(1);
    expect(listGoalsWithProgress(replacedDb, NOW)).toHaveLength(1);
    expect(replacedDb.select().from(shopItemStat).all()).toHaveLength(1);

    const { db: mergedDb } = await createTestDb();
    const targetAccountId = mergedDb
      .insert(account)
      .values({ bank: "Legacy Bank", last4: "9087", label: "Local label wins" })
      .returning({ id: account.id })
      .get().id;
    savePayment(
      mergedDb,
      {
        amountPaise: 1000,
        shopName: "Legacy dairy",
        upiApp: "gpay",
        upiRef: "legacy-ref-0007",
        discountPaise: 100,
        occurredAt: NOW,
        lines: [{ itemName: "Milk", qty: 2, amountPaise: 1100 }],
      },
      NOW,
    );
    const targetPayment = listPayments(mergedDb)[0];
    const targetRuleId = createAutoRule(mergedDb, targetPayment.shopId!, 1000, targetPayment.lines[0].itemId!, NOW);
    upsertGoal(mergedDb, { itemId: targetPayment.lines[0].itemId!, limitPaise: 90000, limitCount: 30 }, NOW);

    expect(restoreBackupSnapshot(mergedDb, decodedSnapshot, "merge")).toEqual({
      insertedPayments: 3,
      skippedDuplicates: 1,
    });
    const mergedRefund = listPayments(mergedDb).find((row) => row.kind === "refund")!;
    expect(mergedRefund.linkedPaymentId).toBe(targetPayment.id);
    expect(mergedDb.select({ accountId: payment.accountId }).from(payment).where(eq(payment.id, mergedRefund.id)).get()?.accountId).toBe(targetAccountId);
    expect(mergedRefund.autoRuleId).toBe(targetRuleId);
    const mergedTransfers = listPayments(mergedDb).filter((row) => row.kind === "self_transfer");
    expect(mergedTransfers).toHaveLength(2);
    expect(mergedTransfers[0].transferPeerId).toBe(mergedTransfers[1].id);
    expect(mergedTransfers[1].transferPeerId).toBe(mergedTransfers[0].id);
    expect(listAutoRules(mergedDb)).toHaveLength(1);
    expect(listGoalsWithProgress(mergedDb, NOW)).toHaveLength(1);
    const countsAfterFirstMerge = {
      payments: countPayments(mergedDb),
      lines: mergedDb.select().from(itemLine).all().length,
      stats: mergedDb.select().from(shopItemStat).all(),
      goalCount: listGoalsWithProgress(mergedDb, NOW).length,
      ruleCount: listAutoRules(mergedDb).length,
    };
    expect(restoreBackupSnapshot(mergedDb, decodedSnapshot, "merge")).toEqual({
      insertedPayments: 0,
      skippedDuplicates: 4,
    });
    expect({
      payments: countPayments(mergedDb),
      lines: mergedDb.select().from(itemLine).all().length,
      stats: mergedDb.select().from(shopItemStat).all(),
      goalCount: listGoalsWithProgress(mergedDb, NOW).length,
      ruleCount: listAutoRules(mergedDb).length,
    }).toEqual(countsAfterFirstMerge);
  });

  it("exports CSV with proper quoting for commas and quotes", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    savePayment(
      db,
      {
        amountPaise: 12550,
        shopName: 'Chai, "Corner" Stall',
        upiApp: "gpay",
        note: "Two cups, extra ginger",
        occurredAt: NOW,
        lines: [{ itemName: "Chai", amountPaise: 12550, qty: 2 }],
      },
      NOW,
    );
    const csv = exportPaymentsCsv(db);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("Payee,Amount (INR),Direction,Kind,Category,Items");
    expect(lines[0]).toContain(",Source,");
    expect(lines[1]).toContain('"Chai, ""Corner"" Stall"');
    expect(lines[1]).toContain("125.50");
    expect(lines[1]).toContain("Food & drinks");
    expect(lines[1]).toContain("Chai x2");
    expect(lines[1]).toContain(",manual,");
  });

  it("neutralizes spreadsheet formula prefixes in exported user text", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    savePayment(
      db,
      {
        amountPaise: 1000,
        shopName: "=HYPERLINK(\"https://example.invalid\")",
        upiApp: "gpay",
        note: "  +SUM(1,1)",
        occurredAt: NOW,
        lines: [],
      },
      NOW,
    );

    const csv = exportPaymentsCsv(db);
    expect(csv).toContain("'=HYPERLINK(\"\"https://example.invalid\"\")");
    expect(csv).toContain("'+SUM(1,1)");
  });

  it("exports every payment beyond the first page", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    const rows = Array.from({ length: 501 }, (_, index) => ({
      amountPaise: 100 + index,
      occurredAt: NOW + index,
      createdAt: NOW,
      updatedAt: NOW,
    }));
    for (let offset = 0; offset < rows.length; offset += 100) {
      db.insert(payment).values(rows.slice(offset, offset + 100)).run();
    }

    expect(exportPaymentsCsv(db).split("\n")).toHaveLength(502);
  });

  it("exports, merges without duplicates, replaces, and wipes cleanly", async () => {
    const { db: src } = await createTestDb();
    seedStarter(src);
    const pid = savePayment(
      src,
      {
        amountPaise: 6000,
        shopName: "Nandini",
        upiApp: "gpay",
        occurredAt: NOW,
        lines: [{ itemName: "Milk", amountPaise: 6000 }],
      },
      NOW,
    );
    const p = listPayments(src)[0];
    const milkId = p.lines[0].itemId!;
    createAutoRule(src, p.shopId!, 6000, milkId, NOW);
    upsertGoal(src, { itemId: milkId, limitPaise: 150000 }, NOW);
    expect(pid).toBeGreaterThan(0);

    const snap = exportBackupSnapshot(src, NOW);

    // Restore into a second DB that already contains an identical payment
    const { db: dst } = await createTestDb();
    seedStarter(dst);
    savePayment(
      dst,
      {
        amountPaise: 6000,
        shopName: "Nandini",
        upiApp: "gpay",
        occurredAt: NOW,
        lines: [{ itemName: "Milk", amountPaise: 6000 }],
      },
      NOW,
    );
    const merged = restoreBackupSnapshot(dst, snap, "merge");
    expect(merged).toEqual({ insertedPayments: 0, skippedDuplicates: 1 });
    expect(listAutoRules(dst)).toHaveLength(1);
    expect(listGoalsWithProgress(dst, NOW)).toHaveLength(1);

    // Delete everything wipes payments/goals/rules but keeps starter items
    deleteEverything(dst);
    expect(countPayments(dst)).toBe(0);
    expect(listAutoRules(dst)).toHaveLength(0);
    expect(listGoalsWithProgress(dst, NOW)).toHaveLength(0);

    // Replace mode restores everything identically
    const replaced = restoreBackupSnapshot(dst, snap, "replace");
    expect(replaced.insertedPayments).toBe(1);
    expect(countPayments(dst)).toBe(1);
    expect(listAutoRules(dst)).toHaveLength(1);
    expect(listGoalsWithProgress(dst, NOW)).toHaveLength(1);
  });

  it("preserves device-local app-lock settings during backup replacement", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    setSetting(db, "lock.enabled", "1");
    setSetting(db, "lock.biometric", "1");
    setSetting(db, "lock.timeoutMs", "0");
    const backup = exportBackupSnapshot(db, NOW);
    expect(backup.tables.settings.some((entry) => entry.key.startsWith("lock."))).toBe(false);

    restoreBackupSnapshot(db, backup, "replace");

    expect(getSetting(db, "lock.enabled", "0")).toBe("1");
    expect(getSetting(db, "lock.biometric", "0")).toBe("1");
    expect(getSetting(db, "lock.timeoutMs", "60000")).toBe("0");
    deleteEverything(db);
    expect(getSetting(db, "lock.enabled", "0")).toBe("0");
  });

  it("remaps payment and rule references when merge deduplicates a payment", async () => {
    const { db: src } = await createTestDb();
    seedStarter(src);
    const milkId = listItems(src).find((row) => row.name === "Milk")!.id;
    const originalId = savePayment(
      src,
      {
        amountPaise: 1000,
        shopName: "Ledger shop",
        upiApp: "gpay",
        upiRef: "backup-ref-001",
        idempotencyKey: "11111111-1111-4111-8111-111111111111",
        occurredAt: NOW,
        lines: [{ itemId: milkId, amountPaise: 1000 }],
      },
      NOW,
    );
    const sourceShopId = getPayment(src, originalId)!.shopId!;
    src.update(shop)
      .set({
        aliases: ["Ledger alias"],
        upiIds: ["ledger@upi"],
        merchantKind: "business",
        verifiedDomain: "ledger.example",
        resolutionConfidence: 0.9,
        resolutionSource: "bundled",
        userConfirmed: true,
      })
      .where(eq(shop.id, sourceShopId))
      .run();
    const sourceRuleId = createAutoRule(src, sourceShopId, 1000, milkId, NOW);
    src.update(payment).set({ autoRuleId: sourceRuleId }).where(eq(payment.id, originalId)).run();

    const refundId = savePayment(
      src,
      {
        amountPaise: 1500,
        shopName: "Ledger shop",
        upiApp: "gpay",
        idempotencyKey: "22222222-2222-4222-8222-222222222222",
        occurredAt: NOW + 1000,
        lines: [{ itemId: milkId, qty: 3, amountPaise: 1500 }],
      },
      NOW + 1000,
    );
    src.update(payment)
      .set({ kind: "refund", linkedPaymentId: originalId, autoRuleId: sourceRuleId })
      .where(eq(payment.id, refundId))
      .run();

    const transferOutId = savePayment(
      src,
      {
        amountPaise: 5000,
        shopName: "Transfer out",
        upiApp: "other",
        idempotencyKey: "33333333-3333-4333-8333-333333333333",
        occurredAt: NOW + 2000,
        lines: [],
      },
      NOW + 2000,
    );
    const transferInId = savePayment(
      src,
      {
        amountPaise: 5000,
        shopName: "Transfer in",
        upiApp: "other",
        idempotencyKey: "44444444-4444-4444-8444-444444444444",
        occurredAt: NOW + 3000,
        lines: [],
      },
      NOW + 3000,
    );
    src.update(payment)
      .set({ kind: "self_transfer", transferPeerId: transferInId })
      .where(eq(payment.id, transferOutId))
      .run();
    src.update(payment)
      .set({ kind: "self_transfer", transferPeerId: transferOutId })
      .where(eq(payment.id, transferInId))
      .run();
    const snapshot = exportBackupSnapshot(src, NOW);

    const { db: dst } = await createTestDb();
    seedStarter(dst);
    savePayment(dst, { amountPaise: 800, shopName: "Earlier", upiApp: "gpay", lines: [] }, NOW - 1000);
    const duplicateId = savePayment(
      dst,
      {
        amountPaise: 1000,
        shopName: "Ledger shop",
        upiApp: "gpay",
        upiRef: "backup-ref-001",
        idempotencyKey: "11111111-1111-4111-8111-111111111111",
        occurredAt: NOW,
        lines: [{ itemName: "Milk", amountPaise: 1000 }],
      },
      NOW,
    );
    const duplicateShopId = getPayment(dst, duplicateId)!.shopId!;
    const duplicateMilkId = listItems(dst).find((row) => row.name === "Milk")!.id;
    const duplicateRuleId = createAutoRule(dst, duplicateShopId, 1000, duplicateMilkId, NOW);
    const beforeLines = dst.select().from(itemLine).where(eq(itemLine.paymentId, duplicateId)).all();

    expect(restoreBackupSnapshot(dst, snapshot, "merge")).toEqual({
      insertedPayments: 3,
      skippedDuplicates: 1,
    });

    const restoredRefund = dst.select().from(payment).all().find((row) => row.kind === "refund")!;
    const restoredTransfers = dst.select().from(payment).all().filter((row) => row.kind === "self_transfer");
    expect(restoredRefund).toMatchObject({ linkedPaymentId: duplicateId, autoRuleId: duplicateRuleId });
    expect(restoredTransfers).toHaveLength(2);
    const transferOut = restoredTransfers.find((row) => row.occurredAt === NOW + 2000)!;
    const transferIn = restoredTransfers.find((row) => row.occurredAt === NOW + 3000)!;
    expect(transferOut.transferPeerId).toBe(transferIn.id);
    expect(transferIn.transferPeerId).toBe(transferOut.id);
    expect(dst.select().from(payment).where(eq(payment.id, duplicateId)).get()?.idempotencyKey).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(dst.select().from(itemLine).where(eq(itemLine.paymentId, duplicateId)).all()).toEqual(beforeLines);
    expect(dst.select().from(shop).where(eq(shop.id, duplicateShopId)).get()).toMatchObject({
      aliases: expect.arrayContaining(["Ledger alias"]),
      upiIds: ["ledger@upi"],
      merchantKind: "business",
      verifiedDomain: "ledger.example",
      resolutionConfidence: 0.9,
      resolutionSource: "bundled",
      userConfirmed: true,
    });
    const statsAfterFirstRestore = dst.select().from(shopItemStat).where(eq(shopItemStat.shopId, duplicateShopId)).all();
    expect(statsAfterFirstRestore.length).toBeGreaterThan(0);
    expect(restoreBackupSnapshot(dst, snapshot, "merge")).toEqual({
      insertedPayments: 0,
      skippedDuplicates: 4,
    });
    expect(dst.select().from(shopItemStat).where(eq(shopItemStat.shopId, duplicateShopId)).all()).toEqual(
      statsAfterFirstRestore,
    );

    const { db: replacedDb } = await createTestDb();
    expect(restoreBackupSnapshot(replacedDb, snapshot, "replace").insertedPayments).toBe(4);
    expect(getPayment(replacedDb, originalId)?.autoRuleId).toBe(sourceRuleId);
    expect(getPayment(replacedDb, refundId)?.linkedPaymentId).toBe(originalId);
    expect(getPayment(replacedDb, transferOutId)?.transferPeerId).toBe(transferInId);
    expect(getPayment(replacedDb, transferInId)?.transferPeerId).toBe(transferOutId);
  });

  it("normalizes older v1 snapshots with missing arrays and newer columns", async () => {
    const legacy = {
      app: "kharcha",
      schemaVersion: 1,
      exportedAt: NOW,
      tables: {
        categories: [{ id: 1, name: "Essentials" }],
        items: [{ id: 1, name: "Legacy milk", categoryId: 1 }],
        shops: [{ id: 1, displayName: "Old dairy" }],
        payments: [{ id: 1, amountPaise: 3500, occurredAt: NOW, shopId: 1 }],
        itemLines: [{ id: 1, paymentId: 1, itemId: 1, amountPaise: 3500 }],
      },
    };
    const { db: freshDb } = await createTestDb();
    expect(restoreBackupSnapshot(freshDb, legacy, "replace")).toEqual({
      insertedPayments: 1,
      skippedDuplicates: 0,
    });
    expect(getPayment(freshDb, 1)).toMatchObject({
      amountPaise: 3500,
      direction: "debit",
      kind: "spend",
      source: "manual",
      discountPaise: 0,
      lines: [{ itemName: "Legacy milk", qty: 1, amountPaise: 3500 }],
    });
    expect(freshDb.select().from(payment).where(eq(payment.id, 1)).get()?.idempotencyKey).toBeNull();

    const merged = restoreBackupSnapshot(freshDb, legacy, "merge");
    expect(merged).toEqual({ insertedPayments: 0, skippedDuplicates: 1 });
    expect(countPayments(freshDb)).toBe(1);
    expect(getPayment(freshDb, 1)?.lines).toHaveLength(1);
  });

  it("preserves legitimate same-timestamp, same-amount payments while keeping genuine duplicate suppression and repeated-merge idempotency", async () => {
    const { db: src } = await createTestDb();
    seedStarter(src);
    // Two distinct shops at the exact same timestamp & amount
    savePayment(src, { amountPaise: 2000, shopName: "Tea Corner", upiApp: "gpay", occurredAt: NOW, lines: [] }, NOW);
    savePayment(src, { amountPaise: 2000, shopName: "Bakery", upiApp: "gpay", occurredAt: NOW, lines: [] }, NOW);
    // Two identical purchases at the same shop, timestamp & amount (no upiRef, no idempotencyKey)
    savePayment(src, { amountPaise: 2000, shopName: "Tea Corner", upiApp: "gpay", occurredAt: NOW, lines: [] }, NOW);
    // Same shop, timestamp & amount with distinct upiRefs
    savePayment(
      src,
      { amountPaise: 2000, shopName: "Tea Corner", upiApp: "gpay", upiRef: "ref-a", occurredAt: NOW, lines: [] },
      NOW,
    );
    savePayment(
      src,
      { amountPaise: 2000, shopName: "Tea Corner", upiApp: "gpay", upiRef: "ref-b", occurredAt: NOW, lines: [] },
      NOW,
    );
    const snap = exportBackupSnapshot(src, NOW);

    const { db: dst } = await createTestDb();
    seedStarter(dst);
    // Destination already has 1 of the unkeyed Tea Corner payments AND ref-a
    savePayment(dst, { amountPaise: 2000, shopName: "Tea Corner", upiApp: "gpay", occurredAt: NOW, lines: [] }, NOW);
    savePayment(
      dst,
      { amountPaise: 2000, shopName: "Tea Corner", upiApp: "gpay", upiRef: "ref-a", occurredAt: NOW, lines: [] },
      NOW,
    );

    const firstMerge = restoreBackupSnapshot(dst, snap, "merge");
    expect(firstMerge).toEqual({ insertedPayments: 3, skippedDuplicates: 2 });
    expect(countPayments(dst)).toBe(5);
    const allDst = listPayments(dst);
    expect(allDst.filter((row) => row.shopName === "Tea Corner")).toHaveLength(4);
    expect(allDst.filter((row) => row.shopName === "Bakery")).toHaveLength(1);
    expect(allDst.map((row) => row.upiRef).filter(Boolean).sort()).toEqual(["ref-a", "ref-b"]);

    // Repeated merge must remain strictly idempotent
    const secondMerge = restoreBackupSnapshot(dst, snap, "merge");
    expect(secondMerge).toEqual({ insertedPayments: 0, skippedDuplicates: 5 });
    expect(countPayments(dst)).toBe(5);
  });

  it("reconciles shop_item_stat using L + C across disjoint, overlapping, mixed legacy, repeated merge, delete, replace integrity, and failed-transaction rollback", async () => {
    const chaiId = (db: Awaited<ReturnType<typeof createTestDb>>["db"]) =>
      listItems(db).find((row) => row.name === "Chai")!.id;

    // 1. Disjoint post-0009 devices for identical (Tea Stall, Chai, 2000): 1 + 1 -> 2, deleting one leaves 1
    const { db: devA } = await createTestDb();
    seedStarter(devA);
    const pA = savePayment(
      devA,
      {
        amountPaise: 2000,
        shopName: "Tea Stall",
        upiApp: "gpay",
        idempotencyKey: "10000000-0000-4000-8000-000000000001",
        occurredAt: NOW,
        lines: [{ itemId: chaiId(devA), amountPaise: 2000 }],
      },
      NOW,
    );
    const { db: devB } = await createTestDb();
    seedStarter(devB);
    savePayment(
      devB,
      {
        amountPaise: 2000,
        shopName: "Tea Stall",
        upiApp: "gpay",
        idempotencyKey: "10000000-0000-4000-8000-000000000002",
        occurredAt: NOW + 1000,
        lines: [{ itemId: chaiId(devB), amountPaise: 2000 }],
      },
      NOW + 1000,
    );
    const snapB = exportBackupSnapshot(devB, NOW + 2000);
    expect(restoreBackupSnapshot(devA, snapB, "merge")).toEqual({ insertedPayments: 1, skippedDuplicates: 0 });
    expect(devA.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 2 }]);
    expect(devA.select().from(shopItemStatCredit).all()).toHaveLength(2);
    // Repeated merge is idempotent
    expect(restoreBackupSnapshot(devA, snapB, "merge")).toEqual({ insertedPayments: 0, skippedDuplicates: 1 });
    expect(devA.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 2 }]);
    // Deleting one credited payment preserves the other's count
    deletePayment(devA, pA);
    expect(devA.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 1 }]);
    expect(devA.select().from(shopItemStatCredit).all()).toHaveLength(1);

    // 2. Overlapping post-0009 devices: A has {P1, P2}, B has {P1, P3} -> merged total = 3
    const { db: ovA } = await createTestDb();
    seedStarter(ovA);
    const sharedKey = "20000000-0000-4000-8000-000000000001";
    const sharedIdA = savePayment(
      ovA,
      {
        amountPaise: 2000,
        shopName: "Tea Stall",
        upiApp: "gpay",
        idempotencyKey: sharedKey,
        occurredAt: NOW,
        lines: [{ itemId: chaiId(ovA), amountPaise: 2000 }],
      },
      NOW,
    );
    savePayment(
      ovA,
      {
        amountPaise: 2000,
        shopName: "Tea Stall",
        upiApp: "gpay",
        idempotencyKey: "20000000-0000-4000-8000-000000000002",
        occurredAt: NOW + 100,
        lines: [{ itemId: chaiId(ovA), amountPaise: 2000 }],
      },
      NOW + 100,
    );
    const { db: ovB } = await createTestDb();
    seedStarter(ovB);
    savePayment(
      ovB,
      {
        amountPaise: 2000,
        shopName: "Tea Stall",
        upiApp: "gpay",
        idempotencyKey: sharedKey,
        occurredAt: NOW,
        lines: [{ itemId: chaiId(ovB), amountPaise: 2000 }],
      },
      NOW,
    );
    savePayment(
      ovB,
      {
        amountPaise: 2000,
        shopName: "Tea Stall",
        upiApp: "gpay",
        idempotencyKey: "20000000-0000-4000-8000-000000000003",
        occurredAt: NOW + 200,
        lines: [{ itemId: chaiId(ovB), amountPaise: 2000 }],
      },
      NOW + 200,
    );
    const ovSnapB = exportBackupSnapshot(ovB, NOW + 300);
    expect(restoreBackupSnapshot(ovA, ovSnapB, "merge")).toEqual({ insertedPayments: 1, skippedDuplicates: 1 });
    expect(ovA.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 3 }]);
    expect(ovA.select().from(shopItemStatCredit).all()).toHaveLength(3);
    expect(restoreBackupSnapshot(ovA, ovSnapB, "merge")).toEqual({ insertedPayments: 0, skippedDuplicates: 2 });
    expect(ovA.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 3 }]);
    deletePayment(ovA, sharedIdA);
    expect(ovA.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 2 }]);

    // 3. Mixed legacy (L=2) + attributed (C=1 on dst, C=1 on src) -> T=4, repeated merge = 4, delete both -> L=2
    const { db: mixBase, raw: mixRaw } = await createTestDb({ throughMigration: "0008_cold_red_hulk.sql" });
    seedStarter(mixBase);
    const mixChaiId = chaiId(mixBase);
    const mixShopId = mixBase
      .insert(shop)
      .values({ displayName: "Mixed Stall", aliases: [], upiIds: [], merchantKind: "unknown" })
      .returning({ id: shop.id })
      .get().id;
    mixRaw.run(
      `insert into payment (amount_paise, direction, occurred_at, shop_id, upi_app, status, kind, source, raw_payee, discount_paise, created_at, updated_at)
       values (2000, 'debit', ?, ?, 'gpay', 'tagged', 'spend', 'manual', 'Mixed Stall', 0, ?, ?),
              (2000, 'debit', ?, ?, 'gpay', 'tagged', 'spend', 'manual', 'Mixed Stall', 0, ?, ?)`,
      [NOW, mixShopId, NOW, NOW, NOW + 50, mixShopId, NOW + 50, NOW + 50],
    );
    mixRaw.run(
      "insert into item_line (payment_id, item_id, qty, amount_paise) values (1, ?, 1, 2000), (2, ?, 1, 2000)",
      [mixChaiId, mixChaiId],
    );
    mixRaw.run(
      "insert into shop_item_stat (shop_id, item_id, amount_bucket, times_chosen, last_chosen_at) values (?, ?, 2000, 2, ?)",
      [mixShopId, mixChaiId, NOW + 50],
    );
    const pre0009Snap = readV7BackupSnapshot(mixRaw);

    const { db: mixDst } = await createTestDb();
    restoreBackupSnapshot(mixDst, pre0009Snap, "replace");
    const { db: mixSrc } = await createTestDb();
    restoreBackupSnapshot(mixSrc, pre0009Snap, "replace");

    const p3 = savePayment(
      mixDst,
      {
        amountPaise: 2000,
        shopName: "Mixed Stall",
        upiApp: "gpay",
        idempotencyKey: "30000000-0000-4000-8000-000000000003",
        occurredAt: NOW + 200,
        lines: [{ itemId: chaiId(mixDst), amountPaise: 2000 }],
      },
      NOW + 200,
    );
    savePayment(
      mixSrc,
      {
        amountPaise: 2000,
        shopName: "Mixed Stall",
        upiApp: "gpay",
        idempotencyKey: "30000000-0000-4000-8000-000000000004",
        occurredAt: NOW + 300,
        lines: [{ itemId: chaiId(mixSrc), amountPaise: 2000 }],
      },
      NOW + 300,
    );
    const mixSrcSnap = exportBackupSnapshot(mixSrc, NOW + 400);
    expect(restoreBackupSnapshot(mixDst, mixSrcSnap, "merge")).toEqual({ insertedPayments: 1, skippedDuplicates: 2 });
    expect(mixDst.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 4 }]);
    expect(mixDst.select().from(shopItemStatCredit).all()).toHaveLength(2);
    expect(restoreBackupSnapshot(mixDst, mixSrcSnap, "merge")).toEqual({ insertedPayments: 0, skippedDuplicates: 3 });
    expect(mixDst.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 4 }]);

    // Pre-0009 snapshot merge onto mixed dst keeps T=4 untouched
    expect(restoreBackupSnapshot(mixDst, pre0009Snap, "merge")).toEqual({ insertedPayments: 0, skippedDuplicates: 2 });
    expect(mixDst.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 4 }]);

    const p4 = mixDst
      .select({ id: payment.id })
      .from(payment)
      .where(eq(payment.idempotencyKey, "30000000-0000-4000-8000-000000000004"))
      .get()!.id;
    deletePayment(mixDst, p3);
    expect(mixDst.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 3 }]);
    deletePayment(mixDst, p4);
    expect(mixDst.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 2 }]);
    expect(mixDst.select().from(shopItemStatCredit).all()).toEqual([]);

    // 4. Replace restore preserves valid credits and rejects inconsistent C > T atomically
    const validMixedSnap = exportBackupSnapshot(mixSrc, NOW + 500);
    const { db: repDb } = await createTestDb();
    restoreBackupSnapshot(repDb, validMixedSnap, "replace");
    expect(repDb.select().from(shopItemStat).all()).toMatchObject([{ timesChosen: 3 }]);
    expect(repDb.select().from(shopItemStatCredit).all()).toHaveLength(1);

    const rollbackShopId = repDb.select({ id: shop.id }).from(shop).get()!.id;
    repDb.insert(sourceEvent).values({
      type: "manual",
      receivedAt: NOW,
      rawText: "synthetic rollback marker",
      parserVersion: 1,
      status: "txn",
      dedupeHash: "synthetic-rollback-marker",
    }).run();
    repDb.insert(merchantLogo).values({ shopId: rollbackShopId, status: "pending", updatedAt: NOW }).run();

    const beforeInvalidReplace = {
      snapshot: exportBackupSnapshot(repDb, NOW),
      payments: repDb.select().from(payment).all(),
      stats: repDb.select().from(shopItemStat).all(),
      credits: repDb.select().from(shopItemStatCredit).all(),
      sourceEvents: repDb.select().from(sourceEvent).all(),
      merchantLogos: repDb.select().from(merchantLogo).all(),
    };
    const inconsistentReplace = structuredClone(validMixedSnap);
    inconsistentReplace.tables.shopItemStats[0].timesChosen = 0; // C=1 > T=0
    expect(() => restoreBackupSnapshot(repDb, inconsistentReplace, "replace")).toThrow(/exceed/i);
    expect({
      snapshot: exportBackupSnapshot(repDb, NOW),
      payments: repDb.select().from(payment).all(),
      stats: repDb.select().from(shopItemStat).all(),
      credits: repDb.select().from(shopItemStatCredit).all(),
      sourceEvents: repDb.select().from(sourceEvent).all(),
      merchantLogos: repDb.select().from(merchantLogo).all(),
    }).toEqual(beforeInvalidReplace);

    // 5. Failed merge rolls back inserted payments, credits, and stats atomically
    const failingMergeSnap = exportBackupSnapshot(devB, NOW + 600);
    failingMergeSnap.tables.shopItemStatCredits[0].credits = 0;
    expect(() => restoreBackupSnapshot(repDb, failingMergeSnap, "merge")).toThrow(/Invalid backup shop-item credit/i);
    expect({
      snapshot: exportBackupSnapshot(repDb, NOW),
      payments: repDb.select().from(payment).all(),
      stats: repDb.select().from(shopItemStat).all(),
      credits: repDb.select().from(shopItemStatCredit).all(),
      sourceEvents: repDb.select().from(sourceEvent).all(),
      merchantLogos: repDb.select().from(merchantLogo).all(),
    }).toEqual(beforeInvalidReplace);
  });

  it("previews backup payment counts and formats replace confirmation copy", async () => {
    const { db } = await createTestDb();
    seedStarter(db);
    savePayment(
      db,
      { amountPaise: 4200, shopName: "Chai Point", upiApp: "gpay", occurredAt: NOW, lines: [] },
      NOW,
    );
    const snap = exportBackupSnapshot(db, NOW);
    expect(previewBackupSnapshotCounts(snap)).toEqual({ payments: 1 });
    expect(() => previewBackupSnapshotCounts({ app: "other" })).toThrow(/Unrecognised backup structure/i);
    expect(replaceConfirmMessage(3, 1)).toContain("This replaces 3 payments with 1 payment from the backup.");
    expect(replaceConfirmMessage(1, 2)).toContain("This replaces 1 payment with 2 payments from the backup.");
  });
});
