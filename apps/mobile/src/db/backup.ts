import { and, eq, notLike, sql } from "drizzle-orm";
import { formatTime, istDayKey } from "../lib/days";
import { appLabel } from "../lib/starter";
import { invalidateMerchantCache } from "../merchants/resolver";
import { listPayments, refreshSearch, seedStarter } from "./repo";
import {
  account,
  autoRule,
  category,
  goal,
  item,
  itemLine,
  merchantAlias,
  merchantLogo,
  payment,
  setting,
  shop,
  shopItemStat,
  shopItemStatCredit,
  sourceEvent,
} from "./schema";
import type { Db } from "./types";

export type BackupSnapshot = {
  app: "kharcha";
  schemaVersion: 1;
  exportedAt: number;
  tables: {
    categories: (typeof category.$inferSelect)[];
    items: (typeof item.$inferSelect)[];
    shops: (typeof shop.$inferSelect)[];
    merchantAliases: (typeof merchantAlias.$inferSelect)[];
    accounts: (typeof account.$inferSelect)[];
    payments: (typeof payment.$inferSelect)[];
    itemLines: (typeof itemLine.$inferSelect)[];
    shopItemStats: (typeof shopItemStat.$inferSelect)[];
    shopItemStatCredits: (typeof shopItemStatCredit.$inferSelect)[];
    autoRules: (typeof autoRule.$inferSelect)[];
    goals: (typeof goal.$inferSelect)[];
    settings: (typeof setting.$inferSelect)[];
  };
};

function wipeAllTables(tx: Db, preserveDeviceLock = false) {
  tx.run(sql`delete from payment_fts`);
  tx.delete(goal).run();
  tx.delete(autoRule).run();
  tx.delete(shopItemStatCredit).run();
  tx.delete(shopItemStat).run();
  tx.delete(itemLine).run();
  tx.delete(sourceEvent).run();
  tx.delete(payment).run();
  tx.delete(merchantLogo).run();
  tx.delete(merchantAlias).run();
  tx.delete(shop).run();
  tx.delete(item).run();
  tx.delete(category).run();
  tx.delete(account).run();
  if (preserveDeviceLock) tx.delete(setting).where(notLike(setting.key, "lock.%")).run();
  else tx.delete(setting).run();
}

export function exportBackupSnapshot(db: Db, now = Date.now()): BackupSnapshot {
  return {
    app: "kharcha",
    schemaVersion: 1,
    exportedAt: now,
    tables: {
      categories: db.select().from(category).all(),
      items: db.select().from(item).all(),
      shops: db.select().from(shop).all(),
      merchantAliases: db.select().from(merchantAlias).all(),
      accounts: db.select().from(account).all(),
      payments: db.select().from(payment).all(),
      itemLines: db.select().from(itemLine).all(),
      shopItemStats: db.select().from(shopItemStat).all(),
      shopItemStatCredits: db.select().from(shopItemStatCredit).all(),
      autoRules: db.select().from(autoRule).all(),
      goals: db.select().from(goal).all(),
      settings: db
        .select()
        .from(setting)
        .all()
        .filter((s) => !s.key.startsWith("lock.")),
    },
  };
}

function normalizeBackupSnapshot(raw: unknown): BackupSnapshot {
  if (!raw || typeof raw !== "object") throw new Error("Unrecognised backup structure");
  const candidate = raw as Partial<BackupSnapshot>;
  if (candidate.app !== "kharcha" || candidate.schemaVersion !== 1 || !candidate.tables || typeof candidate.tables !== "object") {
    throw new Error("Unrecognised backup structure");
  }

  const tables = candidate.tables as Partial<BackupSnapshot["tables"]>;
  const rows = <K extends keyof BackupSnapshot["tables"]>(key: K): BackupSnapshot["tables"][K] => {
    const value = tables[key];
    if (value === undefined) return [] as unknown as BackupSnapshot["tables"][K];
    if (!Array.isArray(value)) throw new Error(`Invalid backup table: ${key}`);
    return value as BackupSnapshot["tables"][K];
  };
  const stringArray = (value: unknown, table: string): string[] => {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) {
      throw new Error(`Invalid backup metadata: ${table}`);
    }
    return value;
  };
  const exportedAt = typeof candidate.exportedAt === "number" ? candidate.exportedAt : Date.now();
  const categories = rows("categories").map((row) => ({ ...row, icon: row.icon ?? null, colour: row.colour ?? null }));
  const items = rows("items").map((row) => ({
    ...row,
    categoryId: row.categoryId ?? null,
    unit: row.unit ?? null,
    archived: row.archived ?? false,
  }));
  const shops = rows("shops").map((row) => ({
    ...row,
    aliases: stringArray(row.aliases, "shops.aliases"),
    upiIds: stringArray(row.upiIds, "shops.upiIds"),
    defaultCategoryId: row.defaultCategoryId ?? null,
    canonicalKey: row.canonicalKey ?? null,
    merchantKind: row.merchantKind ?? "unknown",
    verifiedDomain: row.verifiedDomain ?? null,
    resolutionConfidence: row.resolutionConfidence ?? 0,
    resolutionSource: row.resolutionSource ?? null,
    userConfirmed: row.userConfirmed ?? false,
  }));
  const merchantAliases = rows("merchantAliases").map((row) => ({
    ...row,
    source: row.source ?? "auto",
    confidence: row.confidence ?? 1,
    createdAt: row.createdAt ?? exportedAt,
  }));
  const accounts = rows("accounts").map((row) => ({ ...row, label: row.label ?? null }));
  const payments = rows("payments").map((row) => ({
    ...row,
    direction: row.direction ?? "debit",
    shopId: row.shopId ?? null,
    upiApp: row.upiApp ?? null,
    accountId: row.accountId ?? null,
    upiRef: row.upiRef ?? null,
    idempotencyKey: row.idempotencyKey ?? null,
    status: row.status ?? "untagged",
    kind: row.kind ?? "spend",
    paidForName: row.paidForName ?? null,
    settledAt: row.settledAt ?? null,
    note: row.note ?? null,
    source: row.source ?? "manual",
    linkedPaymentId: row.linkedPaymentId ?? null,
    transferPeerId: row.transferPeerId ?? null,
    autoRuleId: row.autoRuleId ?? null,
    rawPayee: row.rawPayee ?? null,
    rawUpiId: row.rawUpiId ?? null,
    discountPaise: row.discountPaise ?? 0,
    createdAt: row.createdAt ?? row.occurredAt ?? exportedAt,
    updatedAt: row.updatedAt ?? row.createdAt ?? row.occurredAt ?? exportedAt,
  }));
  const itemLines = rows("itemLines").map((row) => ({
    ...row,
    itemId: row.itemId ?? null,
    qty: row.qty ?? 1,
  }));
  const shopItemStats = rows("shopItemStats").map((row) => ({
    ...row,
    timesChosen: row.timesChosen ?? 0,
    lastChosenAt: row.lastChosenAt ?? exportedAt,
  }));
  const shopItemStatCredits = rows("shopItemStatCredits").map((row) => ({
    paymentId: row.paymentId,
    shopId: row.shopId,
    itemId: row.itemId,
    amountBucket: row.amountBucket,
    credits: row.credits ?? 1,
  }));
  const autoRules = rows("autoRules").map((row) => ({
    ...row,
    enabled: row.enabled ?? true,
    createdAt: row.createdAt ?? exportedAt,
  }));
  const goals = rows("goals").map((row) => ({
    ...row,
    itemId: row.itemId ?? null,
    categoryId: row.categoryId ?? null,
    limitPaise: row.limitPaise ?? null,
    limitCount: row.limitCount ?? null,
    createdAt: row.createdAt ?? exportedAt,
    updatedAt: row.updatedAt ?? row.createdAt ?? exportedAt,
  }));
  const settings = rows("settings");

  return {
    app: "kharcha",
    schemaVersion: 1,
    exportedAt,
    tables: {
      categories,
      items,
      shops,
      merchantAliases,
      accounts,
      payments,
      itemLines,
      shopItemStats,
      shopItemStatCredits,
      autoRules,
      goals,
      settings,
    },
  };
}

export function previewBackupSnapshotCounts(raw: unknown): { payments: number } {
  const snap = normalizeBackupSnapshot(raw);
  return { payments: snap.tables.payments.length };
}

export function replaceConfirmMessage(currentPayments: number, backupPayments: number): string {
  const currentLabel = currentPayments === 1 ? "1 payment" : `${currentPayments} payments`;
  const backupLabel = backupPayments === 1 ? "1 payment" : `${backupPayments} payments`;
  return `This replaces ${currentLabel} with ${backupLabel} from the backup. Your app-lock settings stay on this phone. Pending unreviewed captured messages are not included in backups and will be cleared. This cannot be undone.`;
}

/**
 * Restores an encrypted backup snapshot (PRD F1, edge 24).
 * - `"replace"` clears local data and restores everything cleanly with original relationships.
 * - `"merge"` keeps existing data and adds non-duplicate payments (matched by `upiRef`, or time+amount+direction).
 */
export function restoreBackupSnapshot(
  db: Db,
  raw: unknown,
  mode: "replace" | "merge" = "merge",
): { insertedPayments: number; skippedDuplicates: number } {
  const snap = normalizeBackupSnapshot(raw);
  let insertedPayments = 0;
  let skippedDuplicates = 0;

  db.transaction((tx) => {
    const t = snap.tables;

    if (mode === "replace") {
      // Lock preferences and their PIN live on this device, not in the portable backup.
      wipeAllTables(tx, true);

      const categoryIds = new Set(t.categories.map((row) => row.id));
      const itemIds = new Set(t.items.map((row) => row.id));
      const shopIds = new Set(t.shops.map((row) => row.id));
      const accountIds = new Set(t.accounts.map((row) => row.id));
      const paymentIds = new Set(t.payments.map((row) => row.id));
      const validRules = t.autoRules.filter((row) => shopIds.has(row.shopId) && itemIds.has(row.itemId));
      const ruleIds = new Set(validRules.map((row) => row.id));

      for (const c of t.categories) tx.insert(category).values(c).run();
      for (const i of t.items) {
        tx.insert(item).values({ ...i, categoryId: i.categoryId && categoryIds.has(i.categoryId) ? i.categoryId : null }).run();
      }
      for (const s of t.shops) {
        tx.insert(shop)
          .values({
            ...s,
            defaultCategoryId:
              s.defaultCategoryId && categoryIds.has(s.defaultCategoryId) ? s.defaultCategoryId : null,
          })
          .run();
      }
      for (const a of t.merchantAliases) tx.insert(merchantAlias).values(a).onConflictDoNothing().run();
      for (const ac of t.accounts) tx.insert(account).values(ac).onConflictDoNothing().run();
      for (const p of t.payments) {
        tx.insert(payment)
          .values({
            ...p,
            shopId: p.shopId && shopIds.has(p.shopId) ? p.shopId : null,
            accountId: p.accountId && accountIds.has(p.accountId) ? p.accountId : null,
            linkedPaymentId: p.linkedPaymentId && paymentIds.has(p.linkedPaymentId) ? p.linkedPaymentId : null,
            transferPeerId: p.transferPeerId && paymentIds.has(p.transferPeerId) ? p.transferPeerId : null,
            autoRuleId: p.autoRuleId && ruleIds.has(p.autoRuleId) ? p.autoRuleId : null,
            discountPaise: p.discountPaise ?? 0,
          })
          .run();
        insertedPayments++;
      }
      for (const l of t.itemLines) {
        if (!paymentIds.has(l.paymentId)) throw new Error("Backup item line references a missing payment");
        tx.insert(itemLine)
          .values({ ...l, itemId: l.itemId && itemIds.has(l.itemId) ? l.itemId : null })
          .run();
      }
      const validStats = t.shopItemStats.filter((st) => shopIds.has(st.shopId) && itemIds.has(st.itemId));
      const statTotalByKey = new Map<string, number>();
      for (const st of validStats) {
        const key = `${st.shopId}:${st.itemId}:${st.amountBucket}`;
        statTotalByKey.set(key, (statTotalByKey.get(key) ?? 0) + st.timesChosen);
      }
      const creditTotalByKey = new Map<string, number>();
      for (const credit of t.shopItemStatCredits) {
        if (!Number.isInteger(credit.credits) || credit.credits <= 0) {
          throw new Error("Invalid backup shop-item credit");
        }
        if (!paymentIds.has(credit.paymentId) || !shopIds.has(credit.shopId) || !itemIds.has(credit.itemId)) {
          throw new Error("Backup shop-item credit references a missing payment, shop, or item");
        }
        const key = `${credit.shopId}:${credit.itemId}:${credit.amountBucket}`;
        creditTotalByKey.set(key, (creditTotalByKey.get(key) ?? 0) + credit.credits);
      }
      for (const [key, totalCredits] of creditTotalByKey) {
        const statTotal = statTotalByKey.get(key) ?? 0;
        if (totalCredits > statTotal) {
          throw new Error("Backup shop-item credits exceed recorded statistics");
        }
      }
      for (const st of validStats) {
        tx.insert(shopItemStat).values(st).onConflictDoNothing().run();
      }
      for (const credit of t.shopItemStatCredits) {
        tx.insert(shopItemStatCredit).values(credit).onConflictDoNothing().run();
      }
      for (const r of validRules) tx.insert(autoRule).values(r).onConflictDoNothing().run();
      for (const g of t.goals) {
        const validItemId = g.itemId && itemIds.has(g.itemId) ? g.itemId : null;
        const validCategoryId = g.categoryId && categoryIds.has(g.categoryId) ? g.categoryId : null;
        if (validItemId || validCategoryId) {
          tx.insert(goal).values({ ...g, itemId: validItemId, categoryId: validCategoryId }).run();
        }
      }
      for (const kv of t.settings) {
        if (!kv.key.startsWith("lock.")) tx.insert(setting).values(kv).onConflictDoNothing().run();
      }
      if (!t.categories.length) seedStarter(tx);
      refreshSearch(
        tx,
        t.payments.map((p) => p.id),
      );
      return;
    }

    // Merge mode: remap IDs into local database and deduplicate payments by UPI ref or time+amount+direction.
    const catMap = new Map<number, number>();
    for (const c of t.categories) {
      const existing = tx
        .select({ id: category.id })
        .from(category)
        .where(sql`lower(${category.name}) = lower(${c.name})`)
        .get();
      if (existing) catMap.set(c.id, existing.id);
      else {
        const id = tx
          .insert(category)
          .values({ name: c.name, icon: c.icon, colour: c.colour })
          .returning({ id: category.id })
          .get().id;
        catMap.set(c.id, id);
      }
    }

    const itemMap = new Map<number, number>();
    for (const i of t.items) {
      const existing = tx
        .select({ id: item.id })
        .from(item)
        .where(sql`lower(${item.name}) = lower(${i.name})`)
        .get();
      if (existing) itemMap.set(i.id, existing.id);
      else {
        const id = tx
          .insert(item)
          .values({
            name: i.name,
            categoryId: i.categoryId ? (catMap.get(i.categoryId) ?? null) : null,
            unit: i.unit,
            archived: i.archived,
          })
          .returning({ id: item.id })
          .get().id;
        itemMap.set(i.id, id);
      }
    }

    const shopMap = new Map<number, number>();
    for (const s of t.shops) {
      const existing = tx
        .select()
        .from(shop)
        .where(sql`lower(${shop.displayName}) = lower(${s.displayName})`)
        .get();
      const mappedCategoryId = s.defaultCategoryId ? (catMap.get(s.defaultCategoryId) ?? null) : null;
      if (existing) {
        shopMap.set(s.id, existing.id);
        const sourceHasHigherConfidence = s.resolutionConfidence > existing.resolutionConfidence;
        const aliases = [...new Map([...existing.aliases, ...s.aliases, s.displayName]
          .filter((value) => value && value.toLowerCase() !== existing.displayName.toLowerCase())
          .map((value) => [value.toLowerCase(), value])).values()];
        const upiIds = [...new Map([...existing.upiIds, ...s.upiIds]
          .filter(Boolean)
          .map((value) => [value.toLowerCase(), value])).values()];
        tx.update(shop)
          .set({
            aliases,
            upiIds,
            defaultCategoryId: existing.defaultCategoryId ?? mappedCategoryId,
            canonicalKey: existing.canonicalKey ?? s.canonicalKey,
            merchantKind: existing.merchantKind === "unknown" ? s.merchantKind : existing.merchantKind,
            verifiedDomain: existing.verifiedDomain ?? s.verifiedDomain,
            resolutionConfidence: Math.max(existing.resolutionConfidence, s.resolutionConfidence),
            resolutionSource: sourceHasHigherConfidence
              ? (s.resolutionSource ?? existing.resolutionSource)
              : (existing.resolutionSource ?? s.resolutionSource),
            userConfirmed: existing.userConfirmed || s.userConfirmed,
          })
          .where(eq(shop.id, existing.id))
          .run();
      } else {
        const id = tx
          .insert(shop)
          .values({
            displayName: s.displayName,
            aliases: s.aliases,
            upiIds: s.upiIds,
            defaultCategoryId: mappedCategoryId,
            canonicalKey: s.canonicalKey,
            merchantKind: s.merchantKind,
            verifiedDomain: s.verifiedDomain,
            resolutionConfidence: s.resolutionConfidence,
            resolutionSource: s.resolutionSource,
            userConfirmed: s.userConfirmed,
          })
          .returning({ id: shop.id })
          .get().id;
        shopMap.set(s.id, id);
      }
    }

    for (const s of t.shops) {
      const mappedShopId = shopMap.get(s.id);
      if (!mappedShopId) continue;
      const target = tx.select().from(shop).where(eq(shop.id, mappedShopId)).get();
      if (target) {
        for (const alias of s.aliases) {
          tx.insert(merchantAlias)
            .values({
              shopId: mappedShopId,
              aliasValue: alias,
              aliasNorm: alias.trim().toLowerCase(),
              kind: "name",
              source: "user",
              confidence: 0.95,
              createdAt: snap.exportedAt,
            })
            .onConflictDoNothing({ target: [merchantAlias.aliasNorm, merchantAlias.kind] })
            .run();
        }
        for (const upiId of s.upiIds) {
          tx.insert(merchantAlias)
            .values({
              shopId: mappedShopId,
              aliasValue: upiId,
              aliasNorm: upiId.trim().toLowerCase(),
              kind: "upi_id",
              source: "user",
              confidence: 1,
              createdAt: snap.exportedAt,
            })
            .onConflictDoNothing({ target: [merchantAlias.aliasNorm, merchantAlias.kind] })
            .run();
        }
      }
    }

    for (const a of t.merchantAliases) {
      const mappedShop = shopMap.get(a.shopId);
      if (!mappedShop) continue;
      tx.insert(merchantAlias)
        .values({
          shopId: mappedShop,
          aliasValue: a.aliasValue,
          aliasNorm: a.aliasNorm,
          kind: a.kind,
          source: a.source,
          confidence: a.confidence,
          createdAt: a.createdAt,
        })
        .onConflictDoNothing({ target: [merchantAlias.aliasNorm, merchantAlias.kind] })
        .run();
    }

    const acctMap = new Map<number, number>();
    for (const ac of t.accounts) {
      const existing = tx
        .select({ id: account.id })
        .from(account)
        .where(sql`${account.bank} = ${ac.bank} and ${account.last4} = ${ac.last4}`)
        .get();
      if (existing) acctMap.set(ac.id, existing.id);
      else {
        const id = tx
          .insert(account)
          .values({ bank: ac.bank, last4: ac.last4, label: ac.label })
          .returning({ id: account.id })
          .get().id;
        acctMap.set(ac.id, id);
      }
    }

    const mergeFallbackSig = (row: {
      occurredAt: number;
      amountPaise: number;
      direction: string;
      shopId: number | null;
      upiApp: string | null;
      kind: string;
      source: string;
      note: string | null;
      rawPayee: string | null;
    }) =>
      JSON.stringify([
        row.occurredAt,
        row.amountPaise,
        row.direction,
        row.shopId,
        row.upiApp ?? null,
        row.kind,
        row.source,
        row.note ?? null,
        row.rawPayee?.trim().toLowerCase() ?? null,
      ]);

    const existingPayments = tx
      .select({
        id: payment.id,
        upiRef: payment.upiRef,
        idempotencyKey: payment.idempotencyKey,
        occurredAt: payment.occurredAt,
        amountPaise: payment.amountPaise,
        direction: payment.direction,
        shopId: payment.shopId,
        upiApp: payment.upiApp,
        kind: payment.kind,
        source: payment.source,
        note: payment.note,
        rawPayee: payment.rawPayee,
      })
      .from(payment)
      .all();
    const seenRefs = new Map(
      existingPayments.filter((row) => row.upiRef).map((row) => [row.upiRef!, row.id]),
    );
    const seenKeys = new Map(
      existingPayments.filter((row) => row.idempotencyKey).map((row) => [row.idempotencyKey!, row.id]),
    );
    const sigPool = new Map<string, { id: number; idempotencyKey: string | null }[]>();
    for (const row of existingPayments) {
      if (row.upiRef) continue;
      const sig = mergeFallbackSig(row);
      const list = sigPool.get(sig) ?? [];
      list.push({ id: row.id, idempotencyKey: row.idempotencyKey });
      sigPool.set(sig, list);
    }
    const consumeFromPool = (id: number) => {
      for (const [sig, list] of sigPool.entries()) {
        const idx = list.findIndex((entry) => entry.id === id);
        if (idx !== -1) {
          list.splice(idx, 1);
          if (!list.length) sigPool.delete(sig);
          break;
        }
      }
    };

    const paymentMap = new Map<number, number>();
    const insertedSourcePaymentIds = new Set<number>();
    const insertedIds: number[] = [];
    for (const p of t.payments) {
      const mappedShopId = p.shopId ? (shopMap.get(p.shopId) ?? null) : null;
      let duplicateId =
        (p.idempotencyKey ? seenKeys.get(p.idempotencyKey) : undefined) ??
        (p.upiRef ? seenRefs.get(p.upiRef) : undefined);
      if (duplicateId !== undefined) {
        consumeFromPool(duplicateId);
      } else if (!p.upiRef) {
        const sig = mergeFallbackSig({
          occurredAt: p.occurredAt,
          amountPaise: p.amountPaise,
          direction: p.direction,
          shopId: mappedShopId,
          upiApp: p.upiApp,
          kind: p.kind,
          source: p.source,
          note: p.note,
          rawPayee: p.rawPayee,
        });
        const list = sigPool.get(sig);
        const matchIdx = list?.findIndex(
          (entry) => !entry.idempotencyKey || !p.idempotencyKey || entry.idempotencyKey === p.idempotencyKey,
        );
        if (list && matchIdx !== undefined && matchIdx !== -1) {
          duplicateId = list.splice(matchIdx, 1)[0].id;
          if (!list.length) sigPool.delete(sig);
        }
      }
      if (duplicateId !== undefined) {
        paymentMap.set(p.id, duplicateId);
        skippedDuplicates++;
        continue;
      }

      const newId = tx
        .insert(payment)
        .values({
          amountPaise: p.amountPaise,
          direction: p.direction,
          occurredAt: p.occurredAt,
          shopId: mappedShopId,
          upiApp: p.upiApp,
          accountId: p.accountId ? (acctMap.get(p.accountId) ?? null) : null,
          upiRef: p.upiRef,
          idempotencyKey: p.idempotencyKey,
          status: p.status,
          kind: p.kind,
          paidForName: p.paidForName,
          settledAt: p.settledAt,
          note: p.note,
          source: p.source,
          linkedPaymentId: null,
          transferPeerId: null,
          autoRuleId: null,
          rawPayee: p.rawPayee,
          rawUpiId: p.rawUpiId,
          discountPaise: p.discountPaise ?? 0,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
        })
        .returning({ id: payment.id })
        .get().id;
      paymentMap.set(p.id, newId);
      insertedSourcePaymentIds.add(p.id);
      insertedIds.push(newId);
      insertedPayments++;
      if (p.idempotencyKey) seenKeys.set(p.idempotencyKey, newId);
      if (p.upiRef) seenRefs.set(p.upiRef, newId);
    }

    for (const l of t.itemLines) {
      const newPid = paymentMap.get(l.paymentId);
      if (newPid === undefined || !insertedSourcePaymentIds.has(l.paymentId)) continue;
      tx.insert(itemLine)
        .values({
          paymentId: newPid,
          itemId: l.itemId ? (itemMap.get(l.itemId) ?? null) : null,
          qty: l.qty,
          amountPaise: l.amountPaise,
        })
        .run();
    }

    const statKey = (shopId: number, itemId: number, bucket: number) => `${shopId}:${itemId}:${bucket}`;
    const allStatKeys = new Map<string, { shopId: number; itemId: number; amountBucket: number }>();
    const registerStatKey = (shopId: number, itemId: number, bucket: number) => {
      const k = statKey(shopId, itemId, bucket);
      if (!allStatKeys.has(k)) allStatKeys.set(k, { shopId, itemId, amountBucket: bucket });
      return k;
    };

    const dstStats = new Map<string, { timesChosen: number; lastChosenAt: number }>();
    for (const st of tx.select().from(shopItemStat).all()) {
      const k = registerStatKey(st.shopId, st.itemId, st.amountBucket);
      dstStats.set(k, { timesChosen: st.timesChosen, lastChosenAt: st.lastChosenAt });
    }
    const cDstByKey = new Map<string, number>();
    for (const credit of tx.select().from(shopItemStatCredit).all()) {
      const k = registerStatKey(credit.shopId, credit.itemId, credit.amountBucket);
      cDstByKey.set(k, (cDstByKey.get(k) ?? 0) + credit.credits);
    }

    const srcStats = new Map<string, { timesChosen: number; lastChosenAt: number }>();
    for (const st of t.shopItemStats) {
      const sid = shopMap.get(st.shopId);
      const iid = itemMap.get(st.itemId);
      if (!sid || !iid) continue;
      const k = registerStatKey(sid, iid, st.amountBucket);
      const prev = srcStats.get(k);
      srcStats.set(k, {
        timesChosen: (prev?.timesChosen ?? 0) + st.timesChosen,
        lastChosenAt: Math.max(prev?.lastChosenAt ?? 0, st.lastChosenAt),
      });
    }

    const cSrcAllByKey = new Map<string, number>();
    const deltaCInsertedByKey = new Map<string, number>();
    for (const credit of t.shopItemStatCredits) {
      if (!Number.isInteger(credit.credits) || credit.credits <= 0) {
        throw new Error("Invalid backup shop-item credit");
      }
      const sid = shopMap.get(credit.shopId);
      const iid = itemMap.get(credit.itemId);
      const pid = paymentMap.get(credit.paymentId);
      const isInserted = insertedSourcePaymentIds.has(credit.paymentId);
      if (isInserted && (!sid || !iid || pid === undefined)) {
        throw new Error("Backup shop-item credit references a missing payment, shop, or item");
      }
      if (!sid || !iid) continue;
      const k = registerStatKey(sid, iid, credit.amountBucket);
      cSrcAllByKey.set(k, (cSrcAllByKey.get(k) ?? 0) + credit.credits);
      if (isInserted && pid !== undefined) {
        deltaCInsertedByKey.set(k, (deltaCInsertedByKey.get(k) ?? 0) + credit.credits);
        tx.insert(shopItemStatCredit)
          .values({
            paymentId: pid,
            shopId: sid,
            itemId: iid,
            amountBucket: credit.amountBucket,
            credits: credit.credits,
          })
          .onConflictDoUpdate({
            target: [
              shopItemStatCredit.paymentId,
              shopItemStatCredit.shopId,
              shopItemStatCredit.itemId,
              shopItemStatCredit.amountBucket,
            ],
            set: { credits: sql`${shopItemStatCredit.credits} + ${credit.credits}` },
          })
          .run();
      }
    }

    for (const [k, { shopId, itemId, amountBucket }] of allStatKeys) {
      const tDst = dstStats.get(k)?.timesChosen ?? 0;
      const cDst = cDstByKey.get(k) ?? 0;
      const lDst = Math.max(0, tDst - cDst);
      const tSrc = srcStats.get(k)?.timesChosen ?? 0;
      const cSrc = cSrcAllByKey.get(k) ?? 0;
      const lSrc = Math.max(0, tSrc - cSrc);
      const deltaC = deltaCInsertedByKey.get(k) ?? 0;
      const mergedTotal = Math.max(lDst, lSrc) + cDst + deltaC;
      if (mergedTotal <= 0) continue;
      const mergedLastAt = Math.max(
        dstStats.get(k)?.lastChosenAt ?? 0,
        srcStats.get(k)?.lastChosenAt ?? 0,
        deltaC > 0 ? snap.exportedAt : 0,
      );
      tx.insert(shopItemStat)
        .values({ shopId, itemId, amountBucket, timesChosen: mergedTotal, lastChosenAt: mergedLastAt })
        .onConflictDoUpdate({
          target: [shopItemStat.shopId, shopItemStat.itemId, shopItemStat.amountBucket],
          set: { timesChosen: mergedTotal, lastChosenAt: mergedLastAt },
        })
        .run();
    }

    const autoRuleMap = new Map<number, number>();
    for (const r of t.autoRules) {
      const sid = shopMap.get(r.shopId);
      const iid = itemMap.get(r.itemId);
      if (!sid || !iid) continue;
      const existing = tx
        .select({ id: autoRule.id })
        .from(autoRule)
        .where(and(eq(autoRule.shopId, sid), eq(autoRule.amountPaise, r.amountPaise)))
        .get();
      if (existing) {
        autoRuleMap.set(r.id, existing.id);
      } else {
        const id = tx
          .insert(autoRule)
          .values({ shopId: sid, amountPaise: r.amountPaise, itemId: iid, enabled: r.enabled, createdAt: r.createdAt })
          .returning({ id: autoRule.id })
          .get().id;
        autoRuleMap.set(r.id, id);
      }
    }

    const paymentsBySourceId = new Map(t.payments.map((row) => [row.id, row]));
    for (const sourceId of insertedSourcePaymentIds) {
      const row = paymentsBySourceId.get(sourceId);
      const mappedPaymentId = paymentMap.get(sourceId);
      if (!row || mappedPaymentId === undefined) continue;
      tx.update(payment)
        .set({
          linkedPaymentId: row.linkedPaymentId === null ? null : (paymentMap.get(row.linkedPaymentId) ?? null),
          transferPeerId: row.transferPeerId === null ? null : (paymentMap.get(row.transferPeerId) ?? null),
          autoRuleId: row.autoRuleId === null ? null : (autoRuleMap.get(row.autoRuleId) ?? null),
        })
        .where(eq(payment.id, mappedPaymentId))
        .run();
    }

    for (const g of t.goals) {
      const iid = g.itemId ? (itemMap.get(g.itemId) ?? null) : null;
      const cid = !iid && g.categoryId ? (catMap.get(g.categoryId) ?? null) : null;
      if (!iid && !cid) continue;
      const exists = tx
        .select({ id: goal.id })
        .from(goal)
        .where(iid ? eq(goal.itemId, iid) : eq(goal.categoryId, cid!))
        .get();
      if (!exists) {
        tx.insert(goal)
          .values({
            itemId: iid,
            categoryId: cid,
            limitPaise: g.limitPaise,
            limitCount: g.limitCount,
            createdAt: g.createdAt,
            updatedAt: g.updatedAt,
          })
          .run();
      }
    }

    for (const kv of t.settings) {
      if (!kv.key.startsWith("lock.")) tx.insert(setting).values(kv).onConflictDoNothing().run();
    }

    if (insertedIds.length) refreshSearch(tx, insertedIds);
  });

  invalidateMerchantCache();
  return { insertedPayments, skippedDuplicates };
}

function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Spreadsheet apps may execute cells beginning with formula markers. Treat leading
  // whitespace/control characters as part of the prefix so those values stay inert too.
  if (/^[\u0000-\u0020]*[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC-4180 CSV export of every payment (PRD F3). */
export function exportPaymentsCsv(db: Db): string {
  const rows = [] as ReturnType<typeof listPayments>;
  const pageSize = 500;
  let offset = 0;
  while (true) {
    const page = listPayments(db, {}, pageSize, offset);
    rows.push(...page);
    if (page.length < pageSize) break;
    offset += page.length;
  }
  const header = [
    "Date",
    "Time",
    "Payee",
    "Amount (INR)",
    "Direction",
    "Kind",
    "Category",
    "Items",
    "UPI App",
    "Status",
    "Source",
    "Paid For",
    "Settled",
    "UPI Ref",
    "Note",
  ].join(",");

  const body = rows.map((p) => {
    const itemsText = p.lines
      .filter((l) => l.itemName)
      .map((l) => (l.qty > 1 ? `${l.itemName} x${l.qty}` : l.itemName!))
      .join("; ");
    const categories = [...new Set(p.lines.map((l) => l.categoryName).filter((c): c is string => Boolean(c)))].join("; ");
    return [
      istDayKey(p.occurredAt),
      formatTime(p.occurredAt),
      p.shopName ?? p.rawPayee ?? "",
      (p.amountPaise / 100).toFixed(2),
      p.direction,
      p.kind,
      categories,
      itemsText,
      p.upiApp ? appLabel(p.upiApp) : "",
      p.status,
      p.source,
      p.paidForName ?? "",
      p.settledAt ? istDayKey(p.settledAt) : "",
      p.upiRef ?? "",
      p.note ?? "",
    ]
      .map(csvCell)
      .join(",");
  });

  return [header, ...body].join("\n");
}

/** Deletes every user record and re-seeds clean starter categories & items (PRD F4). */
export function deleteEverything(db: Db) {
  db.transaction((tx) => {
    wipeAllTables(tx);
    seedStarter(tx);
  });
  invalidateMerchantCache();
}
