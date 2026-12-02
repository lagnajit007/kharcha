import { eq, sql } from "drizzle-orm";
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
    autoRules: (typeof autoRule.$inferSelect)[];
    goals: (typeof goal.$inferSelect)[];
    settings: (typeof setting.$inferSelect)[];
  };
};

function wipeAllTables(tx: Db) {
  tx.run(sql`delete from payment_fts`);
  tx.delete(goal).run();
  tx.delete(autoRule).run();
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
  tx.delete(setting).run();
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
  const snap = raw as BackupSnapshot;
  if (snap?.app !== "kharcha" || snap?.schemaVersion !== 1 || !snap?.tables) {
    throw new Error("Unrecognised backup structure");
  }
  let insertedPayments = 0;
  let skippedDuplicates = 0;

  db.transaction((tx) => {
    const t = snap.tables;

    if (mode === "replace") {
      wipeAllTables(tx);

      for (const c of t.categories) tx.insert(category).values(c).run();
      for (const i of t.items) tx.insert(item).values(i).run();
      for (const s of t.shops) tx.insert(shop).values(s).run();
      for (const a of t.merchantAliases) tx.insert(merchantAlias).values(a).onConflictDoNothing().run();
      for (const ac of t.accounts) tx.insert(account).values(ac).onConflictDoNothing().run();
      for (const p of t.payments) {
        tx.insert(payment)
          .values({
            ...p,
            discountPaise: p.discountPaise ?? 0,
          })
          .run();
        insertedPayments++;
      }
      for (const l of t.itemLines) tx.insert(itemLine).values(l).run();
      for (const st of t.shopItemStats) tx.insert(shopItemStat).values(st).onConflictDoNothing().run();
      for (const r of t.autoRules) tx.insert(autoRule).values(r).onConflictDoNothing().run();
      for (const g of t.goals) tx.insert(goal).values(g).run();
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
        .select({ id: shop.id })
        .from(shop)
        .where(sql`lower(${shop.displayName}) = lower(${s.displayName})`)
        .get();
      if (existing) shopMap.set(s.id, existing.id);
      else {
        const id = tx
          .insert(shop)
          .values({
            displayName: s.displayName,
            aliases: s.aliases,
            upiIds: s.upiIds,
            defaultCategoryId: s.defaultCategoryId ? (catMap.get(s.defaultCategoryId) ?? null) : null,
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

    const existingPayments = tx
      .select({
        upiRef: payment.upiRef,
        occurredAt: payment.occurredAt,
        amountPaise: payment.amountPaise,
        direction: payment.direction,
      })
      .from(payment)
      .all();
    const seenRefs = new Set(existingPayments.map((p) => p.upiRef).filter((r): r is string => !!r));
    const seenSigs = new Set(existingPayments.map((p) => `${p.occurredAt}:${p.amountPaise}:${p.direction}`));

    const paymentMap = new Map<number, number>();
    const insertedIds: number[] = [];
    for (const p of t.payments) {
      const sig = `${p.occurredAt}:${p.amountPaise}:${p.direction}`;
      if ((p.upiRef && seenRefs.has(p.upiRef)) || seenSigs.has(sig)) {
        skippedDuplicates++;
        continue;
      }
      if (p.upiRef) seenRefs.add(p.upiRef);
      seenSigs.add(sig);

      const newId = tx
        .insert(payment)
        .values({
          amountPaise: p.amountPaise,
          direction: p.direction,
          occurredAt: p.occurredAt,
          shopId: p.shopId ? (shopMap.get(p.shopId) ?? null) : null,
          upiApp: p.upiApp,
          accountId: p.accountId ? (acctMap.get(p.accountId) ?? null) : null,
          upiRef: p.upiRef,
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
      insertedIds.push(newId);
      insertedPayments++;
    }

    for (const l of t.itemLines) {
      const newPid = paymentMap.get(l.paymentId);
      if (!newPid) continue;
      tx.insert(itemLine)
        .values({
          paymentId: newPid,
          itemId: l.itemId ? (itemMap.get(l.itemId) ?? null) : null,
          qty: l.qty,
          amountPaise: l.amountPaise,
        })
        .run();
    }

    for (const r of t.autoRules) {
      const sid = shopMap.get(r.shopId);
      const iid = itemMap.get(r.itemId);
      if (!sid || !iid) continue;
      tx.insert(autoRule)
        .values({ shopId: sid, amountPaise: r.amountPaise, itemId: iid, enabled: r.enabled, createdAt: r.createdAt })
        .onConflictDoNothing({ target: [autoRule.shopId, autoRule.amountPaise] })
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
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC-4180 CSV export of every payment (PRD F3). */
export function exportPaymentsCsv(db: Db): string {
  const rows = listPayments(db, {}, 100_000);
  const header = [
    "Date",
    "Time",
    "Payee",
    "Amount (INR)",
    "Direction",
    "Kind",
    "UPI App",
    "Status",
    "Items",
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
    return [
      istDayKey(p.occurredAt),
      formatTime(p.occurredAt),
      p.shopName ?? p.rawPayee ?? "",
      (p.amountPaise / 100).toFixed(2),
      p.direction,
      p.kind,
      p.upiApp ? appLabel(p.upiApp) : "",
      p.status,
      itemsText,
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
