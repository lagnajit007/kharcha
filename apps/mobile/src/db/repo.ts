import { AUTO_TAG_OFFER_STREAK, DEFAULT_PRESELECT_STREAK } from "../logic/suggestions";
import { and, desc, eq, gte, inArray, lt, lte, ne, sql } from "drizzle-orm";
import { amountBucket, splitEvenly } from "../lib/split";
import { comparableMonthEnd, isFuture, istDayKey, monthOffsetForTimestamp, monthRange } from "../lib/days";
import { FALLBACK_CATEGORY, STARTER_CATEGORIES, STARTER_ITEMS, starterByAmount } from "../lib/starter";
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
import { getBundledBrand } from "../merchants/bundled";
import {
  getMerchantPresentations,
  invalidateMerchantCache,
  resolveMerchantIdentity,
  syncShopAliasesAfterEdit,
} from "../merchants/resolver";
import type { MerchantKind, MerchantLogoStatus, MerchantPresentation } from "../merchants/types";

/** Thrown for problems the person can fix; the message is shown to them as written. */
export class InputError extends Error {}

const MAX_AMOUNT_PAISE = 10_00_000_00; // ₹10,00,000

const cleanName = (s: string) => s.trim().replace(/\s+/g, " ");

export type LineInput = { itemId?: number; itemName?: string; unlinked?: boolean; qty?: number; amountPaise: number };
export type PaymentInput = {
  amountPaise: number;
  shopName: string;
  upiApp: string;
  note?: string | null;
  occurredAt?: number;
  discountPaise?: number;
  upiRef?: string | null;
  idempotencyKey?: string | null;
  source?: "manual" | "share";
  lines: LineInput[];
};

// ---------------------------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------------------------

function validate(input: PaymentInput, now: number) {
  const amount = input.amountPaise;
  if (!Number.isInteger(amount) || amount <= 0) throw new InputError("Amount must be more than zero");
  if (amount > MAX_AMOUNT_PAISE) throw new InputError("That amount looks too large");
  const discountPaise = Math.round(input.discountPaise ?? 0);
  if (!Number.isInteger(discountPaise) || discountPaise < 0 || discountPaise > MAX_AMOUNT_PAISE) {
    throw new InputError("Discount must be zero or positive");
  }
  const shopName = cleanName(input.shopName ?? "");
  if (!shopName) throw new InputError("Add the shop or person you paid");
  if (shopName.length > 120) throw new InputError("Shop name is too long");
  const occurredAt = input.occurredAt ?? now;
  if (isFuture(occurredAt, now)) throw new InputError("The payment time can't be in the future");
  const note = input.note?.trim() ? input.note.trim().slice(0, 500) : null;
  const upiRef = input.upiRef?.trim() ? input.upiRef.trim() : null;
  let sum = 0;
  for (const l of input.lines) {
    if (!Number.isInteger(l.amountPaise) || l.amountPaise <= 0)
      throw new InputError("Each item needs an amount above zero");
    if (l.qty !== undefined && !(l.qty > 0)) throw new InputError("Quantity must be above zero");
    if (!l.itemId && !l.unlinked && !cleanName(l.itemName ?? "")) throw new InputError("Each item needs a name");
    sum += l.amountPaise;
  }
  if (!input.lines.length && discountPaise > 0) {
    throw new InputError("Add item lines or clear the discount before saving");
  }
  if (input.lines.length && sum - discountPaise !== amount) {
    throw new InputError(
      discountPaise > 0
        ? "Item amounts minus discount must add up to the payment total"
        : "Item amounts must add up to the payment total",
    );
  }
  return { amount, discountPaise, shopName, occurredAt, note, upiRef };
}

// ---------------------------------------------------------------------------------------------
// Lookups that create on first use
// ---------------------------------------------------------------------------------------------

function categoryId(db: Db, name: string) {
  return db
    .select({ id: category.id })
    .from(category)
    .where(sql`lower(${category.name}) = lower(${name})`)
    .get()?.id;
}

export function resolveShop(db: Db, name: string) {
  return resolveMerchantIdentity(db, { payee: name, userConfirmed: true })!.shopId;
}

function resolveItem(db: Db, line: LineInput) {
  if (line.itemId) {
    const found = db.select({ id: item.id }).from(item).where(eq(item.id, line.itemId)).get();
    if (!found) throw new InputError("That item no longer exists");
    return found.id;
  }
  const name = cleanName(line.itemName ?? "");
  const found = db
    .select({ id: item.id, archived: item.archived })
    .from(item)
    .where(sql`lower(${item.name}) = lower(${name})`)
    .get();
  if (found) {
    // Typing an archived item's name brings it back.
    if (found.archived) db.update(item).set({ archived: false }).where(eq(item.id, found.id)).run();
    return found.id;
  }
  return db
    .insert(item)
    .values({ name, categoryId: categoryId(db, FALLBACK_CATEGORY) ?? null })
    .returning({ id: item.id })
    .get().id;
}

// ---------------------------------------------------------------------------------------------
// Search index (FTS4, docid = payment id): shop name and aliases, item names, note
// ---------------------------------------------------------------------------------------------

export function refreshSearch(db: Db, paymentIds: number[]) {
  if (!paymentIds.length) return;
  for (const id of paymentIds) {
    db.run(sql`delete from payment_fts where docid = ${id}`);
    db.run(sql`
      insert into payment_fts (docid, body)
      select p.id,
             coalesce(s.display_name, '') || ' ' || coalesce((select group_concat(value, ' ') from json_each(s.aliases)), '')
             || ' ' || coalesce((select group_concat(i.name, ' ') from item_line l join item i on i.id = l.item_id where l.payment_id = p.id), '')
             || ' ' || coalesce(p.note, '')
             || ' ' || coalesce(p.raw_payee, '')
             || ' ' || coalesce(p.raw_upi_id, '')
             || ' ' || coalesce(p.upi_ref, '')
             || ' ' || coalesce(p.paid_for_name, '')
             || ' ' || coalesce(p.upi_app, '')
             || ' ' || coalesce((select coalesce(a.label, a.bank || ' ' || a.last4) from account a where a.id = p.account_id), '')
      from payment p left join shop s on s.id = p.shop_id
      where p.id = ${id}`);
  }
}

/** Payment ids whose shop, item names, payee, ref, account or note match every word (by prefix), newest first. */
export function searchPaymentIds(db: Db, query: string): number[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .slice(0, 8);
  if (!words.length) return [];
  const match = words.map((w) => `${w}*`).join(" ");
  return db
    .all<{ id: number }>(
      sql`select p.id from payment_fts f join payment p on p.id = f.docid
          where payment_fts match ${match} order by p.occurred_at desc, p.id desc`,
    )
    .map((r) => r.id);
}

// ---------------------------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------------------------

function writeLines(db: Db, paymentId: number, lines: LineInput[], keepQty = new Map<number, number>()) {
  for (const l of lines) {
    if (l.unlinked) {
      db.insert(itemLine)
        .values({ paymentId, itemId: null, qty: l.qty ?? 1, amountPaise: l.amountPaise })
        .run();
      continue;
    }
    const itemId = resolveItem(db, l);
    db.insert(itemLine)
      .values({ paymentId, itemId, qty: l.qty ?? keepQty.get(itemId) ?? 1, amountPaise: l.amountPaise })
      .run();
  }
}

function assertUpiRefAvailable(db: Db, upiRef: string, exceptPaymentId?: number) {
  const duplicate = db
    .select({ id: payment.id })
    .from(payment)
    .where(
      exceptPaymentId === undefined
        ? eq(payment.upiRef, upiRef)
        : and(eq(payment.upiRef, upiRef), sql`${payment.id} <> ${exceptPaymentId}`),
    )
    .get();
  if (duplicate) throw new InputError(`A payment with UPI Ref ${upiRef} is already recorded`);
}

function matchesExistingLines(
  tx: Db,
  paymentId: number,
  lines: LineInput[],
): boolean {
  const existingLines = tx
    .select({
      itemId: itemLine.itemId,
      itemName: item.name,
      qty: itemLine.qty,
      amountPaise: itemLine.amountPaise,
    })
    .from(itemLine)
    .leftJoin(item, eq(item.id, itemLine.itemId))
    .where(eq(itemLine.paymentId, paymentId))
    .orderBy(itemLine.id)
    .all();
  if (existingLines.length !== lines.length) return false;
  return lines.every((line, index) => {
    const existing = existingLines[index];
    if (!existing) return false;
    if (line.amountPaise !== existing.amountPaise) return false;
    if ((line.qty ?? 1) !== existing.qty) return false;
    if (line.unlinked) return existing.itemId === null;
    if (line.itemId !== undefined) return existing.itemId === line.itemId;
    return cleanName(line.itemName ?? "").toLowerCase() === (existing.itemName ?? "").toLowerCase();
  });
}

/** Quick add (A4): payment, item lines and shop memory, all or nothing. Returns the payment id. */
export function savePayment(db: Db, input: PaymentInput, now = Date.now()): number {
  const idempotencyKey = input.idempotencyKey?.trim() || null;
  if (idempotencyKey && !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    throw new InputError("That payment submission key is invalid");
  }
  const v = validate(input, now);
  return db.transaction((tx) => {
    if (idempotencyKey) {
      const existing = tx
        .select({
          id: payment.id,
          amountPaise: payment.amountPaise,
          discountPaise: payment.discountPaise,
          rawPayee: payment.rawPayee,
          upiApp: payment.upiApp,
          upiRef: payment.upiRef,
          note: payment.note,
          source: payment.source,
          occurredAt: payment.occurredAt,
        })
        .from(payment)
        .where(eq(payment.idempotencyKey, idempotencyKey))
        .get();
      if (existing) {
        const sameOccurredAt =
          input.occurredAt === undefined || Math.abs(existing.occurredAt - v.occurredAt) <= 60_000;
        const samePayload =
          existing.amountPaise === v.amount &&
          existing.discountPaise === v.discountPaise &&
          (existing.rawPayee ? cleanName(existing.rawPayee).toLowerCase() === v.shopName.toLowerCase() : false) &&
          (existing.upiApp ?? null) === (input.upiApp ?? null) &&
          (existing.upiRef ?? null) === v.upiRef &&
          (existing.note ?? null) === v.note &&
          existing.source === (input.source ?? "manual") &&
          sameOccurredAt &&
          matchesExistingLines(tx, existing.id, input.lines);
        if (!samePayload) {
          throw new InputError("That submission key was already used for a different payment");
        }
        return existing.id;
      }
    }

    if (v.upiRef) assertUpiRefAvailable(tx, v.upiRef);
    const shopId = resolveShop(tx, v.shopName);
    const id = tx
      .insert(payment)
      .values({
        amountPaise: v.amount,
        direction: "debit",
        occurredAt: v.occurredAt,
        shopId,
        upiApp: input.upiApp,
        rawPayee: v.shopName,
        upiRef: v.upiRef,
        idempotencyKey,
        discountPaise: v.discountPaise,
        source: input.source ?? "manual",
        status: input.lines.length ? "tagged" : "untagged",
        kind: "spend",
        note: v.note,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: payment.id })
      .get().id;
    writeLines(tx, id, input.lines);

    // Shop memory: count each chosen item at this shop and amount bucket, and record exact per-payment credits.
    const chosenIds = tx
      .select({ itemId: itemLine.itemId })
      .from(itemLine)
      .where(eq(itemLine.paymentId, id))
      .all()
      .flatMap((l) => (l.itemId ? [l.itemId] : []));
    recordPaymentStatCredits(tx, id, shopId, v.amount, chosenIds, now);
    refreshSearch(tx, [id]);
    return id;
  });
}

/** Edit (A5). Item quantities are kept for items that stay on the payment. Shop memory isn't re-counted. */
export function updatePayment(db: Db, id: number, input: PaymentInput, now = Date.now()) {
  const v = validate(input, now);
  db.transaction((tx) => {
    const existing = tx
      .select({ id: payment.id, occurredAt: payment.occurredAt })
      .from(payment)
      .where(eq(payment.id, id))
      .get();
    if (!existing) throw new InputError("That payment no longer exists");
    const keepQty = new Map(
      tx
        .select({ itemId: itemLine.itemId, qty: itemLine.qty })
        .from(itemLine)
        .where(eq(itemLine.paymentId, id))
        .all()
        .filter((l) => l.itemId)
        .map((l) => [l.itemId!, l.qty]),
    );
    tx.delete(itemLine).where(eq(itemLine.paymentId, id)).run();
    writeLines(tx, id, input.lines, keepQty);
    tx.update(payment)
      .set({
        amountPaise: v.amount,
        shopId: resolveShop(tx, v.shopName),
        rawPayee: v.shopName,
        upiApp: input.upiApp,
        occurredAt: input.occurredAt ?? existing.occurredAt,
        discountPaise: v.discountPaise,
        autoRuleId: null,
        note: v.note,
        status: input.lines.length ? "tagged" : "untagged",
        updatedAt: now,
      })
      .where(eq(payment.id, id))
      .run();
    refreshSearch(tx, [id]);
  });
}

export function deletePayment(db: Db, id: number) {
  db.transaction((tx) => {
    revokePaymentStatCredits(tx, id);
    tx.update(payment).set({ transferPeerId: null }).where(eq(payment.transferPeerId, id)).run();
    tx.update(payment).set({ linkedPaymentId: null }).where(eq(payment.linkedPaymentId, id)).run();
    tx.update(sourceEvent)
      .set({ paymentId: null, status: "ignored", reason: "deleted_payment" })
      .where(eq(sourceEvent.paymentId, id))
      .run();
    tx.run(sql`delete from payment_fts where docid = ${id}`);
    tx.delete(payment).where(eq(payment.id, id)).run(); // item lines cascade
  });
}

// ---------------------------------------------------------------------------------------------
// Items and categories (A7): rename, merge and archive keep every past payment
// ---------------------------------------------------------------------------------------------

const paymentsWithItem = (db: Db, itemId: number) =>
  db
    .selectDistinct({ id: itemLine.paymentId })
    .from(itemLine)
    .where(eq(itemLine.itemId, itemId))
    .all()
    .map((r) => r.id);

const MAX_ITEM_NAME = 60;

export function renameItem(db: Db, id: number, newName: string) {
  const name = cleanName(newName);
  if (!name) throw new InputError("Give the item a name");
  if (name.length > MAX_ITEM_NAME) throw new InputError("Item name is too long");
  db.transaction((tx) => {
    const existing = tx.select({ id: item.id }).from(item).where(eq(item.id, id)).get();
    if (!existing) throw new InputError("That item no longer exists");
    const clash = tx
      .select({ id: item.id })
      .from(item)
      .where(and(sql`lower(${item.name}) = lower(${name})`, sql`${item.id} <> ${id}`))
      .get();
    if (clash) throw new InputError(`An item called "${name}" already exists — merge them instead`);
    tx.update(item).set({ name }).where(eq(item.id, id)).run();
    refreshSearch(tx, paymentsWithItem(tx, id));
  });
}

/** Moves every payment line, shop-memory count, auto-tag rule, and habit goal to `intoId`, then deletes `fromId`. */
export function mergeItems(db: Db, fromId: number, intoId: number) {
  if (fromId === intoId) return;
  db.transaction((tx) => {
    const fromItem = tx.select({ id: item.id }).from(item).where(eq(item.id, fromId)).get();
    const intoItem = tx.select({ id: item.id, archived: item.archived }).from(item).where(eq(item.id, intoId)).get();
    if (!fromItem || !intoItem) throw new InputError("That item no longer exists");
    if (intoItem.archived) tx.update(item).set({ archived: false }).where(eq(item.id, intoId)).run();

    const affected = paymentsWithItem(tx, fromId);
    tx.update(itemLine).set({ itemId: intoId }).where(eq(itemLine.itemId, fromId)).run();
    const sourceRules = tx.select().from(autoRule).where(eq(autoRule.itemId, fromId)).all();
    for (const rule of sourceRules) {
      const targetRule = tx
        .select({ id: autoRule.id })
        .from(autoRule)
        .where(and(eq(autoRule.shopId, rule.shopId), eq(autoRule.amountPaise, rule.amountPaise), eq(autoRule.itemId, intoId)))
        .get();
      if (targetRule) {
        tx.update(payment).set({ autoRuleId: targetRule.id }).where(eq(payment.autoRuleId, rule.id)).run();
        tx.delete(autoRule).where(eq(autoRule.id, rule.id)).run();
      } else {
        tx.update(autoRule).set({ itemId: intoId }).where(eq(autoRule.id, rule.id)).run();
      }
    }

    const intoGoal = tx.select({ id: goal.id }).from(goal).where(eq(goal.itemId, intoId)).get();
    if (!intoGoal) {
      tx.update(goal).set({ itemId: intoId }).where(eq(goal.itemId, fromId)).run();
    } else {
      // When goals collide, the surviving target item's limits take precedence.
      tx.delete(goal).where(eq(goal.itemId, fromId)).run();
    }

    tx.run(sql`
      insert into shop_item_stat (shop_id, item_id, amount_bucket, times_chosen, last_chosen_at)
      select shop_id, ${intoId}, amount_bucket, times_chosen, last_chosen_at from shop_item_stat where item_id = ${fromId}
      on conflict (shop_id, item_id, amount_bucket) do update set
        times_chosen = shop_item_stat.times_chosen + excluded.times_chosen,
        last_chosen_at = max(shop_item_stat.last_chosen_at, excluded.last_chosen_at)`);
    tx.delete(shopItemStat).where(eq(shopItemStat.itemId, fromId)).run();
    tx.run(sql`
      insert into shop_item_stat_credit (payment_id, shop_id, item_id, amount_bucket, credits)
      select payment_id, shop_id, ${intoId}, amount_bucket, credits from shop_item_stat_credit where item_id = ${fromId}
      on conflict (payment_id, shop_id, item_id, amount_bucket) do update set
        credits = shop_item_stat_credit.credits + excluded.credits`);
    tx.delete(shopItemStatCredit).where(eq(shopItemStatCredit.itemId, fromId)).run();
    tx.delete(item).where(eq(item.id, fromId)).run();
    refreshSearch(tx, affected);
  });
}

export function archiveItem(db: Db, id: number, archived: boolean) {
  db.update(item).set({ archived }).where(eq(item.id, id)).run();
}

export function addItem(db: Db, name: string, categoryName = FALLBACK_CATEGORY) {
  const clean = cleanName(name);
  if (!clean) throw new InputError("Give the item a name");
  if (clean.length > MAX_ITEM_NAME) throw new InputError("Item name is too long");
  const exists = db
    .select({ id: item.id })
    .from(item)
    .where(sql`lower(${item.name}) = lower(${clean})`)
    .get();
  if (exists) throw new InputError(`"${clean}" is already in your items`);
  return db
    .insert(item)
    .values({ name: clean, categoryId: categoryId(db, categoryName) ?? null })
    .returning({ id: item.id })
    .get().id;
}

export function deleteUnusedItem(db: Db, id: number) {
  db.transaction((tx) => {
    const existing = tx.select({ id: item.id }).from(item).where(eq(item.id, id)).get();
    if (!existing) throw new InputError("That item no longer exists");
    const usedLine = tx.select({ id: itemLine.id }).from(itemLine).where(eq(itemLine.itemId, id)).limit(1).get();
    if (usedLine) throw new InputError("Payments still use this item — merge or archive it instead");
    const usedRule = tx.select({ id: autoRule.id }).from(autoRule).where(eq(autoRule.itemId, id)).limit(1).get();
    const usedGoal = tx.select({ id: goal.id }).from(goal).where(eq(goal.itemId, id)).limit(1).get();
    if (usedRule || usedGoal) {
      throw new InputError("An auto-tag rule or goal uses this item — merge or remove that first");
    }
    tx.delete(shopItemStatCredit).where(eq(shopItemStatCredit.itemId, id)).run();
    tx.delete(shopItemStat).where(eq(shopItemStat.itemId, id)).run();
    tx.delete(item).where(eq(item.id, id)).run();
  });
}

export function setItemCategory(db: Db, id: number, categoryIdValue: number | null) {
  db.update(item).set({ categoryId: categoryIdValue }).where(eq(item.id, id)).run();
}

/** Starter categories and items, only into an empty database. */
export function seedStarter(db: Db) {
  const any = db.select({ id: category.id }).from(category).limit(1).get();
  if (any) return;
  db.transaction((tx) => {
    for (const c of STARTER_CATEGORIES) tx.insert(category).values(c).run();
    for (const i of STARTER_ITEMS) {
      tx.insert(item)
        .values({ name: i.name, unit: i.unit ?? null, categoryId: categoryId(tx, i.category) ?? null })
        .run();
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------------------------

export type ItemRow = {
  id: number;
  name: string;
  unit: string | null;
  archived: boolean;
  categoryId: number | null;
  categoryName: string | null;
};

export function listItems(db: Db, opts: { includeArchived?: boolean } = {}): ItemRow[] {
  const rows = db
    .select({
      id: item.id,
      name: item.name,
      unit: item.unit,
      archived: item.archived,
      categoryId: item.categoryId,
      categoryName: category.name,
    })
    .from(item)
    .leftJoin(category, eq(category.id, item.categoryId))
    .orderBy(sql`lower(${item.name})`)
    .all();
  return opts.includeArchived === false ? rows.filter((r) => !r.archived) : rows;
}

export function listCategories(db: Db) {
  return db.select().from(category).orderBy(category.id).all();
}

/** Shops, most recently paid first. */
export function listShops(db: Db) {
  return db
    .all<{ id: number; displayName: string; aliases: string }>(
      sql`select s.id, s.display_name as displayName, s.aliases
          from shop s left join payment p on p.shop_id = s.id
          group by s.id order by max(p.occurred_at) desc nulls last, lower(s.display_name)`,
    )
    .map((s) => ({ id: s.id, displayName: s.displayName, aliases: JSON.parse(s.aliases ?? "[]") as string[] }));
}

export type Suggestion = { itemId: number; name: string; timesChosen: number; preselect: boolean };

/** Repeated exact totals from this shop. Never suggest transfer or refund amounts. */
export function shopQuickAmounts(db: Db, shopId: number): number[] {
  return db.all<{ amount: number }>(sql`
    select amount_paise as amount from payment
    where shop_id = ${shopId} and kind = 'spend' and direction = 'debit'
      and status != 'ignored' and amount_paise between 1 and ${MAX_AMOUNT_PAISE}
    group by amount_paise having count(*) >= 2
    order by count(*) desc, max(occurred_at) desc, amount_paise
    limit 5`).map((row) => row.amount);
}

// Nearby amounts may influence ranking, but they must never trigger a default or a rule.
function exactPicks(db: Db, shopId: number, amountPaise: number, itemId: number) {
  return db.get<{ n: number }>(sql`
    select count(distinct c.payment_id) as n from shop_item_stat_credit c
    join payment p on p.id = c.payment_id
    where c.shop_id = ${shopId} and c.item_id = ${itemId}
      and p.shop_id = c.shop_id and p.amount_paise = ${amountPaise}
      and p.kind = 'spend' and p.direction = 'debit' and p.status = 'tagged'
      and (select count(*) from item_line l where l.payment_id = p.id) = 1`)?.n ?? 0;
}

/**
 * Item chips for a shop and amount (PRD C2): ranked by picks at this amount bucket (weighted),
 * then by picks at the shop overall, then recency. Preselection requires matching single-item payments.
 */
export function suggestItems(db: Db, shopId: number, amountPaise: number | null): Suggestion[] {
  const bucket = amountPaise ? amountBucket(amountPaise) : -1;
  const rows = db.all<{ itemId: number; name: string; atBucket: number; overall: number; last: number }>(sql`
    select st.item_id as itemId, i.name as name,
           sum(case when st.amount_bucket = ${bucket} then st.times_chosen else 0 end) as atBucket,
           sum(st.times_chosen) as overall, max(st.last_chosen_at) as last
    from shop_item_stat st join item i on i.id = st.item_id
    where st.shop_id = ${shopId} and i.archived = 0
    group by st.item_id
    order by atBucket * 3 + overall desc, last desc
    limit 8`);
  return rows.map((r, i) => ({
    itemId: r.itemId,
    name: r.name,
    timesChosen: amountPaise ? r.atBucket : r.overall,
    preselect: i === 0 && amountPaise !== null && r.atBucket >= DEFAULT_PRESELECT_STREAK &&
      exactPicks(db, shopId, amountPaise, r.itemId) >= DEFAULT_PRESELECT_STREAK,
  }));
}

export type LineRow = {
  id: number;
  itemId: number | null;
  itemName: string | null;
  categoryName?: string | null;
  qty: number;
  amountPaise: number;
};
export type PaymentRow = {
  id: number;
  amountPaise: number;
  direction: "debit" | "credit";
  occurredAt: number;
  shopId: number | null;
  shopName: string | null;
  rawPayee: string | null;
  rawUpiId: string | null;
  merchant: MerchantPresentation | null;
  upiApp: string | null;
  status: "untagged" | "tagged" | "ignored";
  kind: "spend" | "self_transfer" | "refund" | "paid_for_other" | "reimbursable";
  paidForName: string | null;
  settledAt: number | null;
  autoRuleId: number | null;
  note: string | null;
  source: "manual" | "sms" | "notification" | "share";
  upiRef: string | null;
  discountPaise: number;
  accountLabel: string | null;
  linkedPaymentId: number | null;
  transferPeerId: number | null;
  lines: LineRow[];
};

const paymentColumns = {
  id: payment.id,
  amountPaise: payment.amountPaise,
  direction: payment.direction,
  occurredAt: payment.occurredAt,
  shopId: payment.shopId,
  shopName: shop.displayName,
  rawPayee: payment.rawPayee,
  rawUpiId: payment.rawUpiId,
  upiApp: payment.upiApp,
  status: payment.status,
  kind: payment.kind,
  paidForName: payment.paidForName,
  settledAt: payment.settledAt,
  autoRuleId: payment.autoRuleId,
  note: payment.note,
  source: payment.source,
  upiRef: payment.upiRef,
  discountPaise: payment.discountPaise,
  accountLabel: sql<
    string | null
  >`(select coalesce(a.label, a.bank || ' ••' || a.last4) from account a where a.id = ${payment.accountId})`,
  linkedPaymentId: payment.linkedPaymentId,
  transferPeerId: payment.transferPeerId,
};

function attachLines(db: Db, rows: Omit<PaymentRow, "lines" | "merchant">[]): PaymentRow[] {
  if (!rows.length) return [];
  const lines = db
    .select({
      id: itemLine.id,
      paymentId: itemLine.paymentId,
      itemId: itemLine.itemId,
      itemName: item.name,
      categoryName: category.name,
      qty: itemLine.qty,
      amountPaise: itemLine.amountPaise,
    })
    .from(itemLine)
    .leftJoin(item, eq(item.id, itemLine.itemId))
    .leftJoin(category, eq(category.id, item.categoryId))
    .where(
      inArray(
        itemLine.paymentId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(desc(itemLine.amountPaise))
    .all();
  const byPayment = new Map<number, LineRow[]>();
  for (const { paymentId, ...l } of lines) byPayment.set(paymentId, [...(byPayment.get(paymentId) ?? []), l]);
  const shopIds = rows.map((r) => r.shopId).filter((id): id is number => id !== null);
  const presentations = getMerchantPresentations(db, shopIds);
  return rows.map((r) => ({
    ...r,
    merchant: r.shopId ? (presentations.get(r.shopId) ?? null) : null,
    lines: byPayment.get(r.id) ?? [],
  }));
}

export function getPayment(db: Db, id: number): PaymentRow | undefined {
  const row = db
    .select(paymentColumns)
    .from(payment)
    .leftJoin(shop, eq(shop.id, payment.shopId))
    .where(eq(payment.id, id))
    .get();
  return row ? attachLines(db, [row])[0] : undefined;
}

export type PaymentFilters = {
  query?: string;
  upiApp?: string;
  shopId?: number;
  categoryId?: number;
  categoryIds?: number[];
  itemId?: number;
  untagged?: boolean;
  /** "tagged" = has items (or isn't a spend that needs them). */
  status?: "untagged" | "tagged";
  direction?: "debit" | "credit";
  /** occurred_at range: from inclusive, to exclusive (Unix ms). */
  from?: number;
  to?: number;
  minPaise?: number;
  maxPaise?: number;
};

function paymentFilterWhere(db: Db, f: PaymentFilters) {
  const where = [];
  if (f.query?.trim()) {
    const ids = searchPaymentIds(db, f.query);
    if (!ids.length) return null;
    where.push(inArray(payment.id, ids));
  }
  if (f.upiApp) where.push(eq(payment.upiApp, f.upiApp));
  // “To tag” means an untagged debit spend. Other transaction kinds do not need item tagging.
  if (f.untagged || f.status === "untagged") {
    where.push(
      sql`(${payment.status} = 'untagged' and ${payment.direction} = 'debit' and ${payment.kind} = 'spend')`,
    );
  } else if (f.status === "tagged") {
    where.push(
      sql`not (${payment.status} = 'untagged' and ${payment.direction} = 'debit' and ${payment.kind} = 'spend')`,
    );
  }
  if (f.direction) where.push(eq(payment.direction, f.direction));
  if (f.from !== undefined) where.push(gte(payment.occurredAt, f.from));
  if (f.to !== undefined) where.push(lt(payment.occurredAt, f.to));
  if (f.minPaise !== undefined) where.push(gte(payment.amountPaise, f.minPaise));
  if (f.maxPaise !== undefined) where.push(lte(payment.amountPaise, f.maxPaise));
  if (f.shopId) where.push(eq(payment.shopId, f.shopId));
  if (f.itemId)
    where.push(sql`exists (select 1 from item_line l where l.payment_id = ${payment.id} and l.item_id = ${f.itemId})`);
  const catIds = f.categoryIds?.length ? f.categoryIds : f.categoryId ? [f.categoryId] : [];
  if (catIds.length) {
    where.push(
      sql`exists (select 1 from item_line l join item i on i.id = l.item_id where l.payment_id = ${payment.id} and i.category_id in (${sql.join(
        catIds.map((id) => sql`${id}`),
        sql`, `,
      )}))`,
    );
  }
  return where;
}

/** Count of matching payments in SQLite for live filter sheet summaries. */
export function countPayments(db: Db, f: PaymentFilters = {}): number {
  const where = paymentFilterWhere(db, f);
  if (where === null) return 0;
  return Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(payment)
      .where(where.length ? and(...where) : undefined)
      .get()?.n ?? 0,
  );
}

/** Earliest recorded payment timestamp for month-picker bounds, or null for an empty ledger. */
export function earliestPaymentAt(db: Db): number | null {
  const value = db.select({ earliest: sql<number | null>`min(${payment.occurredAt})` }).from(payment).get()?.earliest;
  return value === null || value === undefined ? null : Number(value);
}

/** Month offsets with at least one payment, computed only when the user opens the month picker. */
export function paymentMonthOffsets(db: Db, now: number): number[] {
  const timestamps = db.select({ occurredAt: payment.occurredAt }).from(payment).all();
  return [...new Set(timestamps.map(({ occurredAt }) => monthOffsetForTimestamp(now, occurredAt)))].sort((a, b) => a - b);
}

/** Full filtered day totals for the history headers, independent of the currently loaded page. */
export function listDailySpendTotals(db: Db, f: PaymentFilters = {}): Record<string, number> {
  const filters = paymentFilterWhere(db, f);
  if (filters === null) return {};
  const dayKey = sql<string>`strftime('%Y-%m-%d', ${payment.occurredAt} / 1000.0, 'unixepoch', '+5 hours', '+30 minutes')`;
  const rows = db
    .select({ dayKey, totalPaise: sql<number>`coalesce(sum(${payment.amountPaise}), 0)` })
    .from(payment)
    .where(and(isOwnSpend, ...filters))
    .groupBy(dayKey)
    .all();
  return Object.fromEntries(rows.map((row) => [row.dayKey, Number(row.totalPaise)]));
}

/** The Payments list (A5): newest first with deterministic ID tie-breaker and offset pagination. */
export function listPayments(db: Db, f: PaymentFilters = {}, limit = 500, offset = 0): PaymentRow[] {
  const where = paymentFilterWhere(db, f);
  if (where === null) return [];
  const rows = db
    .select(paymentColumns)
    .from(payment)
    .leftJoin(shop, eq(shop.id, payment.shopId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(payment.occurredAt), desc(payment.id))
    .limit(limit)
    .offset(offset)
    .all();
  return attachLines(db, rows);
}

/** What counts as my spend: money out, kind "spend" (not transfers, refunds or paid-for-others). */
const isOwnSpend = and(eq(payment.direction, "debit"), eq(payment.kind, "spend"));

type NetSpendLine = {
  id: number;
  paymentId: number;
  itemId: number | null;
  itemName: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColour: string | null;
  shopId: number | null;
  shopName: string | null;
  upiApp: string | null;
  occurredAt: number;
  qty: number;
  amountPaise: number;
};

/**
 * Item lines retain their original receipt prices while payment.amountPaise is the amount actually
 * paid after discounts. Allocate each payment's net amount proportionally across all its lines so
 * category, item, goal and trend totals reconcile to real spending. Largest-remainder allocation
 * keeps every payment's allocated paise exact and deterministic.
 */
function netSpendLines(db: Db, from?: number, to?: number, paymentIds?: number[]): NetSpendLine[] {
  if (paymentIds && paymentIds.length === 0) return [];
  const rows = db
    .select({
      id: itemLine.id,
      paymentId: payment.id,
      itemId: itemLine.itemId,
      itemName: item.name,
      categoryId: item.categoryId,
      categoryName: category.name,
      categoryIcon: category.icon,
      categoryColour: category.colour,
      shopId: payment.shopId,
      shopName: shop.displayName,
      upiApp: payment.upiApp,
      occurredAt: payment.occurredAt,
      qty: itemLine.qty,
      lineAmountPaise: itemLine.amountPaise,
      paidAmountPaise: payment.amountPaise,
    })
    .from(itemLine)
    .innerJoin(payment, eq(payment.id, itemLine.paymentId))
    .leftJoin(item, eq(item.id, itemLine.itemId))
    .leftJoin(category, eq(category.id, item.categoryId))
    .leftJoin(shop, eq(shop.id, payment.shopId))
    .where(
      and(
        isOwnSpend,
        from === undefined ? undefined : gte(payment.occurredAt, from),
        to === undefined ? undefined : lt(payment.occurredAt, to),
        paymentIds === undefined ? undefined : inArray(payment.id, paymentIds),
      ),
    )
    .all();

  const byPayment = new Map<number, typeof rows>();
  for (const line of rows) {
    const group = byPayment.get(line.paymentId);
    if (group) group.push(line);
    else byPayment.set(line.paymentId, [line]);
  }

  const result: NetSpendLine[] = [];
  for (const lines of byPayment.values()) {
    const grossTotal = lines.reduce((sum, line) => sum + line.lineAmountPaise, 0);
    if (grossTotal <= 0) continue;
    const paidTotal = lines[0]!.paidAmountPaise;
    const allocations = lines.map((line) => {
      const exact = (line.lineAmountPaise * paidTotal) / grossTotal;
      const base = Math.floor(exact);
      return { line, amountPaise: base, remainder: exact - base };
    });
    let remaining = paidTotal - allocations.reduce((sum, allocation) => sum + allocation.amountPaise, 0);
    allocations.sort((a, b) => b.remainder - a.remainder || a.line.id - b.line.id);
    for (let index = 0; remaining > 0; index++, remaining--) {
      const allocation = allocations[index];
      if (!allocation) break;
      allocation.amountPaise++;
    }
    for (const { line, amountPaise } of allocations) {
      result.push({
        id: line.id,
        paymentId: line.paymentId,
        itemId: line.itemId,
        itemName: line.itemName,
        categoryId: line.categoryId,
        categoryName: line.categoryName,
        categoryIcon: line.categoryIcon,
        categoryColour: line.categoryColour,
        shopId: line.shopId,
        shopName: line.shopName,
        upiApp: line.upiApp,
        occurredAt: line.occurredAt,
        qty: line.qty,
        amountPaise,
      });
    }
  }
  return result;
}

/** Home (A6): this month vs last month, top items and categories, recent payments. */
export function monthSummary(db: Db, now = Date.now(), monthOffset = 0, recentLimit = 5) {
  const cur = monthRange(now, monthOffset);
  const prev = monthRange(now, monthOffset - 1);
  const currentEnd = monthOffset === 0 ? now + 1 : cur.to;
  const previousEnd = monthOffset === 0 ? comparableMonthEnd(now, -1) : prev.to;
  const total = (from: number, to: number) => {
    const spent = Number(
      db
        .select({ s: sql<number>`coalesce(sum(${payment.amountPaise}), 0)` })
        .from(payment)
        .where(and(isOwnSpend, gte(payment.occurredAt, from), lt(payment.occurredAt, to)))
        .get()?.s ?? 0,
    );
    const refundRows = db
      .select({ amountPaise: payment.amountPaise, linkedPaymentId: payment.linkedPaymentId })
      .from(payment)
      .where(
        and(
          eq(payment.direction, "credit"),
          eq(payment.kind, "refund"),
          gte(payment.occurredAt, from),
          lt(payment.occurredAt, to),
        ),
      )
      .all();
    const refunded = refundRows.reduce((sum, refund) => {
      if (refund.linkedPaymentId === null) return sum + refund.amountPaise;
      const original = db
        .select({ id: payment.id, amountPaise: payment.amountPaise, direction: payment.direction, kind: payment.kind })
        .from(payment)
        .where(eq(payment.id, refund.linkedPaymentId))
        .get();
      if (!original || original.direction !== "debit" || original.kind !== "spend") {
        return sum + refund.amountPaise;
      }
      const owedPaise = Number(
        db
          .select({ s: sql<number>`coalesce(sum(${payment.amountPaise}), 0)` })
          .from(payment)
          .where(
            and(
              eq(payment.linkedPaymentId, original.id),
              eq(payment.direction, "debit"),
              inArray(payment.kind, ["paid_for_other", "reimbursable"]),
            ),
          )
          .get()?.s ?? 0,
      );
      const originalTotal = original.amountPaise + owedPaise;
      const ownRefund = originalTotal > original.amountPaise
        ? Math.floor((refund.amountPaise * original.amountPaise) / originalTotal)
        : refund.amountPaise;
      return sum + ownRefund;
    }, 0);
    return { paise: Math.max(0, spent - refunded), refundedPaise: refunded, refundsExceedSpend: refunded > spent };
  };
  const currentTotal = total(cur.from, currentEnd);
  const previousTotal = total(prev.from, previousEnd);
  const hasHistoryBeforePrevious = Boolean(
    db
      .select({ id: payment.id })
      .from(payment)
      .where(and(isOwnSpend, lt(payment.occurredAt, prev.from)))
      .get(),
  );
  const receivedPaise = Number(
    db
      .select({ s: sql<number>`coalesce(sum(${payment.amountPaise}), 0)` })
      .from(payment)
      .where(
        and(
          eq(payment.direction, "credit"),
          inArray(payment.kind, ["refund", "paid_for_other", "reimbursable"]),
          gte(payment.occurredAt, cur.from),
          lt(payment.occurredAt, currentEnd),
        ),
      )
      .get()?.s ?? 0,
  );

  const itemTotals = new Map<
    number,
    { name: string; categoryName: string | null; totalPaise: number; qty: number; paymentIds: Set<number> }
  >();
  const categoryTotals = new Map<
    number,
    { name: string; icon: string; colour: string; totalPaise: number }
  >();
  for (const line of netSpendLines(db, cur.from, currentEnd)) {
    if (line.itemId !== null && line.itemName !== null) {
      const current = itemTotals.get(line.itemId) ?? {
        name: line.itemName,
        categoryName: line.categoryName,
        totalPaise: 0,
        qty: 0,
        paymentIds: new Set<number>(),
      };
      current.totalPaise += line.amountPaise;
      current.qty += line.qty;
      current.paymentIds.add(line.paymentId);
      itemTotals.set(line.itemId, current);
    }
    if (
      line.categoryId !== null &&
      line.categoryName !== null &&
      line.categoryIcon !== null &&
      line.categoryColour !== null
    ) {
      const current = categoryTotals.get(line.categoryId) ?? {
        name: line.categoryName,
        icon: line.categoryIcon,
        colour: line.categoryColour,
        totalPaise: 0,
      };
      current.totalPaise += line.amountPaise;
      categoryTotals.set(line.categoryId, current);
    }
  }
  const topItems = [...itemTotals.entries()]
    .map(([id, value]) => ({ ...value, id, count: value.paymentIds.size }))
    .sort((a, b) => b.totalPaise - a.totalPaise)
    .slice(0, 5)
    .map(({ paymentIds: _paymentIds, ...value }) => value);
  const topCategories = [...categoryTotals.entries()]
    .map(([id, value]) => ({ ...value, id }))
    .sort((a, b) => b.totalPaise - a.totalPaise)
    .slice(0, 5);

  const recentRows = db
    .select(paymentColumns)
    .from(payment)
    .leftJoin(shop, eq(shop.id, payment.shopId))
    .where(monthOffset !== 0 ? and(gte(payment.occurredAt, cur.from), lt(payment.occurredAt, cur.to)) : undefined)
    .orderBy(desc(payment.occurredAt), desc(payment.id))
    .limit(recentLimit)
    .all();

  return {
    thisMonthPaise: currentTotal.paise,
    lastMonthPaise: previousTotal.paise,
    hasHistoryBeforePrevious,
    refundPaise: currentTotal.refundedPaise,
    refundsExceedSpend: currentTotal.refundsExceedSpend,
    receivedPaise,
    topItems,
    topCategories,
    recent: attachLines(db, recentRows),
  };
}

// ---------------------------------------------------------------------------------------------
// Settings (key/value): onboarding, app-lock preferences
// ---------------------------------------------------------------------------------------------

export function getSetting(db: Db, key: string, fallback: string): string {
  return db.select({ value: setting.value }).from(setting).where(eq(setting.key, key)).get()?.value ?? fallback;
}

export function setSetting(db: Db, key: string, value: string) {
  db.insert(setting).values({ key, value }).onConflictDoUpdate({ target: setting.key, set: { value } }).run();
}

// ---------------------------------------------------------------------------------------------
// Shops (B8): rename and merge keep every past payment and its shop memory (edge 19)
// ---------------------------------------------------------------------------------------------

const jsonList = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === "string" ? JSON.parse(v) : []);
const uniq = (xs: string[]) => [...new Map(xs.filter(Boolean).map((x) => [x.toLowerCase(), x])).values()];

export type ShopRow = {
  id: number;
  displayName: string;
  aliases: string[];
  upiIds: string[];
  payments: number;
  merchantKind: MerchantKind;
  verifiedDomain: string | null;
  userConfirmed: boolean;
  identityBrandKey: string | null;
  logoUri: string | null;
  bundledKey: string | null;
  cacheKey: string | null;
  logoStatus: MerchantLogoStatus | null;
};

/** Shops with their payee names, UPI IDs, and cached merchant logo presentation, most payments first. */
export function listShopDetails(db: Db): ShopRow[] {
  const rows = db.all<{
    id: number;
    displayName: string;
    aliases: string;
    upiIds: string;
    payments: number;
    merchantKind: MerchantKind;
    verifiedDomain: string | null;
    userConfirmed: number;
  }>(
    sql`select s.id, s.display_name as displayName, s.aliases, s.upi_ids as upiIds,
                 s.merchant_kind as merchantKind, s.verified_domain as verifiedDomain,
                 s.user_confirmed as userConfirmed, count(p.id) as payments
          from shop s left join payment p on p.shop_id = s.id
          group by s.id order by count(p.id) desc, lower(s.display_name)`,
  );
  const pres = getMerchantPresentations(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => {
    const m = pres.get(r.id);
    return {
      id: r.id,
      displayName: r.displayName,
      aliases: jsonList(r.aliases),
      upiIds: jsonList(r.upiIds),
      payments: Number(r.payments),
      merchantKind: r.merchantKind ?? "unknown",
      verifiedDomain: m?.domain ?? r.verifiedDomain ?? null,
      userConfirmed: Boolean(r.userConfirmed),
      identityBrandKey: m?.bundledKey ?? null,
      logoUri: m?.logoUri ?? null,
      bundledKey: m?.bundledKey ?? null,
      cacheKey: m?.cacheKey ?? null,
      logoStatus: m?.logoStatus ?? null,
    };
  });
}

const shopPaymentIds = (db: Db, shopId: number) =>
  db
    .select({ id: payment.id })
    .from(payment)
    .where(eq(payment.shopId, shopId))
    .all()
    .map((r) => r.id);

function mergeShopsTx(tx: Db, fromId: number, intoId: number) {
  const from = tx.select().from(shop).where(eq(shop.id, fromId)).get();
  const into = tx.select().from(shop).where(eq(shop.id, intoId)).get();
  if (!from || !into) throw new InputError("That shop no longer exists");
  tx.update(payment).set({ shopId: intoId }).where(eq(payment.shopId, fromId)).run();
  tx.run(sql`
    insert into shop_item_stat (shop_id, item_id, amount_bucket, times_chosen, last_chosen_at)
    select ${intoId}, item_id, amount_bucket, times_chosen, last_chosen_at from shop_item_stat where shop_id = ${fromId}
    on conflict (shop_id, item_id, amount_bucket) do update set
      times_chosen = times_chosen + excluded.times_chosen,
      last_chosen_at = max(last_chosen_at, excluded.last_chosen_at)`);
  tx.run(sql`
    insert into shop_item_stat_credit (payment_id, shop_id, item_id, amount_bucket, credits)
    select payment_id, ${intoId}, item_id, amount_bucket, credits from shop_item_stat_credit where shop_id = ${fromId}
    on conflict (payment_id, shop_id, item_id, amount_bucket) do update set
      credits = shop_item_stat_credit.credits + excluded.credits`);
  tx.delete(shopItemStatCredit).where(eq(shopItemStatCredit.shopId, fromId)).run();
  const sourceAliases = tx.select().from(merchantAlias).where(eq(merchantAlias.shopId, fromId)).all();
  for (const alias of sourceAliases) {
    const collision = tx
      .select({ id: merchantAlias.id })
      .from(merchantAlias)
      .where(and(eq(merchantAlias.aliasNorm, alias.aliasNorm), eq(merchantAlias.kind, alias.kind), eq(merchantAlias.shopId, intoId)))
      .get();
    if (collision) tx.delete(merchantAlias).where(eq(merchantAlias.id, alias.id)).run();
    else tx.update(merchantAlias).set({ shopId: intoId }).where(eq(merchantAlias.id, alias.id)).run();
  }
  const sourceRules = tx.select().from(autoRule).where(eq(autoRule.shopId, fromId)).all();
  for (const rule of sourceRules) {
    const collision = tx
      .select({ id: autoRule.id })
      .from(autoRule)
      .where(and(eq(autoRule.shopId, intoId), eq(autoRule.amountPaise, rule.amountPaise)))
      .get();
    if (collision) {
      tx.update(payment).set({ autoRuleId: collision.id }).where(eq(payment.autoRuleId, rule.id)).run();
      tx.delete(autoRule).where(eq(autoRule.id, rule.id)).run();
    } else {
      tx.update(autoRule).set({ shopId: intoId }).where(eq(autoRule.id, rule.id)).run();
    }
  }
  const fromLogo = tx.select().from(merchantLogo).where(eq(merchantLogo.shopId, fromId)).get();
  const intoLogo = tx.select().from(merchantLogo).where(eq(merchantLogo.shopId, intoId)).get();
  if (fromLogo?.status === "resolved" && (!intoLogo || intoLogo.status !== "resolved")) {
    tx.insert(merchantLogo)
      .values({ ...fromLogo, shopId: intoId })
      .onConflictDoUpdate({
        target: merchantLogo.shopId,
        set: {
          status: fromLogo.status,
          provider: fromLogo.provider,
          bundledKey: fromLogo.bundledKey,
          domain: fromLogo.domain,
          remoteUrl: fromLogo.remoteUrl,
          cacheKey: fromLogo.cacheKey,
          localPath: fromLogo.localPath,
          contentHash: fromLogo.contentHash,
          mimeType: fromLogo.mimeType,
          width: fromLogo.width,
          height: fromLogo.height,
          confidence: fromLogo.confidence,
          attempts: fromLogo.attempts,
          lastCheckedAt: fromLogo.lastCheckedAt,
          nextRetryAt: fromLogo.nextRetryAt,
          negativeUntil: fromLogo.negativeUntil,
          errorReason: fromLogo.errorReason,
          updatedAt: fromLogo.updatedAt,
        },
      })
      .run();
  }
  tx.update(shop)
    .set({
      aliases: uniq([...jsonList(into.aliases), ...jsonList(from.aliases), from.displayName]).filter(
        (a) => a.toLowerCase() !== into.displayName.toLowerCase(),
      ),
      upiIds: uniq([...jsonList(into.upiIds), ...jsonList(from.upiIds)]),
      defaultCategoryId: into.defaultCategoryId ?? from.defaultCategoryId,
      canonicalKey: into.canonicalKey ?? from.canonicalKey,
      verifiedDomain: into.verifiedDomain ?? from.verifiedDomain,
      merchantKind: into.merchantKind === "unknown" ? from.merchantKind : into.merchantKind,
      resolutionConfidence: Math.max(into.resolutionConfidence, from.resolutionConfidence),
      resolutionSource:
        from.resolutionConfidence > into.resolutionConfidence
          ? (from.resolutionSource ?? into.resolutionSource)
          : (into.resolutionSource ?? from.resolutionSource),
      userConfirmed: true,
    })
    .where(eq(shop.id, intoId))
    .run();
  tx.delete(shop).where(eq(shop.id, fromId)).run();
  syncShopAliasesAfterEdit(tx, intoId);
  invalidateMerchantCache(fromId);
  invalidateMerchantCache(intoId);
  refreshSearch(tx, shopPaymentIds(tx, intoId));
}

/** Merge one shop into another: payments, shop memory, names and UPI IDs all move. */
export function mergeShops(db: Db, fromId: number, intoId: number) {
  if (fromId === intoId) return;
  db.transaction((tx) => mergeShopsTx(tx, fromId, intoId));
}

/** Rename a shop; the old name becomes an alias so future SMS still match. */
export function renameShop(db: Db, id: number, newName: string) {
  const name = cleanName(newName);
  if (!name) throw new InputError("Add a name");
  db.transaction((tx) => {
    const current = tx.select().from(shop).where(eq(shop.id, id)).get();
    if (!current) throw new InputError("That shop no longer exists");
    const clash = tx
      .select({ id: shop.id })
      .from(shop)
      .where(and(sql`lower(${shop.displayName}) = lower(${name})`, sql`${shop.id} <> ${id}`))
      .get();
    if (clash) throw new InputError(`A shop called "${name}" already exists — merge them instead`);
    const aliases = uniq([...jsonList(current.aliases), current.displayName]).filter(
      (a) => a.toLowerCase() !== name.toLowerCase(),
    );
    tx.update(shop).set({ displayName: name, aliases, userConfirmed: true }).where(eq(shop.id, id)).run();
    syncShopAliasesAfterEdit(tx, id);
    refreshSearch(tx, shopPaymentIds(tx, id));
  });
}

/** Persist a user-confirmed merchant classification or bundled brand association. */
export function setShopMerchantIdentity(
  db: Db,
  shopId: number,
  merchantKind: MerchantKind,
  brandKey: string | null,
  now = Date.now(),
) {
  const allowedKinds: MerchantKind[] = ["business", "individual", "unknown"];
  if (!allowedKinds.includes(merchantKind)) throw new InputError("Choose a valid merchant type");
  const brand = brandKey ? getBundledBrand(brandKey) : null;
  if (brandKey && !brand) throw new InputError("That brand is not in Kharcha’s verified list");
  if (brand && merchantKind !== "business") throw new InputError("A brand identity must be a business");

  db.transaction((tx) => {
    const current = tx.select().from(shop).where(eq(shop.id, shopId)).get();
    if (!current) throw new InputError("That shop no longer exists");
    const normalizedName = cleanName(current.displayName).toLowerCase();
    tx.update(shop)
      .set({
        canonicalKey: brand?.key ?? `user:${normalizedName}`,
        merchantKind,
        verifiedDomain: brand?.domain ?? null,
        resolutionConfidence: 1,
        resolutionSource: "user_confirmed",
        userConfirmed: true,
      })
      .where(eq(shop.id, shopId))
      .run();
    tx.insert(merchantAlias)
      .values({
        shopId,
        aliasValue: current.displayName,
        aliasNorm: normalizedName,
        kind: "name",
        source: "user",
        confidence: 1,
        createdAt: now,
      })
      .onConflictDoNothing({ target: [merchantAlias.aliasNorm, merchantAlias.kind] })
      .run();
    tx.insert(merchantLogo)
      .values(
        brand
          ? {
              shopId,
              status: "resolved",
              provider: "bundled",
              bundledKey: brand.key,
              domain: brand.domain,
              confidence: 1,
              updatedAt: now,
            }
          : { shopId, status: "user_cleared", updatedAt: now },
      )
      .onConflictDoUpdate({
        target: merchantLogo.shopId,
        set: brand
          ? {
              status: "resolved",
              provider: "bundled",
              bundledKey: brand.key,
              domain: brand.domain,
              remoteUrl: null,
              localPath: null,
              cacheKey: null,
              contentHash: null,
              mimeType: null,
              confidence: 1,
              errorReason: null,
              updatedAt: now,
            }
          : {
              status: "user_cleared",
              bundledKey: null,
              remoteUrl: null,
              localPath: null,
              cacheKey: null,
              contentHash: null,
              mimeType: null,
              updatedAt: now,
            },
      })
      .run();
    invalidateMerchantCache(shopId);
  });
}

/** Lets a user confirm/set a merchant website domain for logo discovery, or clear an incorrect logo. */
export function setShopDomainAndRetry(db: Db, shopId: number, rawDomain: string, now = Date.now()) {
  const domain = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  if (!domain || !/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
    throw new InputError("Enter a valid domain, e.g. swiggy.com");
  }
  db.transaction((tx) => {
    tx.update(shop)
      .set({ verifiedDomain: domain, merchantKind: "business", userConfirmed: true })
      .where(eq(shop.id, shopId))
      .run();
    tx.insert(merchantAlias)
      .values({
        shopId,
        aliasValue: domain,
        aliasNorm: domain,
        kind: "domain",
        source: "user",
        confidence: 1,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: [merchantAlias.aliasNorm, merchantAlias.kind],
        set: { shopId, source: "user", confidence: 1 },
      })
      .run();
    tx.insert(merchantLogo)
      .values({
        shopId,
        status: "pending",
        domain,
        attempts: 0,
        nextRetryAt: null,
        negativeUntil: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: merchantLogo.shopId,
        set: {
          status: "pending",
          domain,
          bundledKey: null,
          localPath: null,
          remoteUrl: null,
          cacheKey: null,
          attempts: 0,
          nextRetryAt: null,
          negativeUntil: null,
          errorReason: null,
          updatedAt: now,
        },
      })
      .run();
  });
  invalidateMerchantCache(shopId);
}

export function clearShopLogo(db: Db, shopId: number, now = Date.now()) {
  db.insert(merchantLogo)
    .values({ shopId, status: "user_cleared", updatedAt: now })
    .onConflictDoUpdate({
      target: merchantLogo.shopId,
      set: {
        status: "user_cleared",
        localPath: null,
        remoteUrl: null,
        bundledKey: null,
        cacheKey: null,
        updatedAt: now,
      },
    })
    .run();
  invalidateMerchantCache(shopId);
}

// ---------------------------------------------------------------------------------------------
// Captured messages (B9) and payment kinds (B7)
// ---------------------------------------------------------------------------------------------

export type UnrecognisedRow = { id: number; sender: string | null; receivedAt: number; text: string };

const isUnrecognised = and(eq(sourceEvent.status, "unrecognised"), sql`${sourceEvent.rawText} is not null`);

/** Messages that look financial but didn't parse, newest first. */
export function listUnrecognised(db: Db, limit = 200): UnrecognisedRow[] {
  return db
    .select({
      id: sourceEvent.id,
      sender: sourceEvent.sender,
      receivedAt: sourceEvent.receivedAt,
      text: sourceEvent.rawText,
    })
    .from(sourceEvent)
    .where(isUnrecognised)
    .orderBy(desc(sourceEvent.receivedAt))
    .limit(limit)
    .all()
    .map((r) => ({ ...r, text: r.text ?? "" }));
}

export const countUnrecognised = (db: Db) =>
  Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(sourceEvent)
      .where(isUnrecognised)
      .get()?.n ?? 0,
  );

/** "Not a payment": hide it from the Unrecognised list. */
export function dismissUnrecognised(db: Db, id: number) {
  db.update(sourceEvent).set({ status: "ignored", reason: "dismissed" }).where(eq(sourceEvent.id, id)).run();
}

/** Mark an unrecognised message as resolved by linking it to the manually saved payment. */
export function resolveUnrecognised(db: Db, id: number, paymentId: number) {
  db.update(sourceEvent)
    .set({ status: "txn", reason: "manual", paymentId })
    .where(eq(sourceEvent.id, id))
    .run();
}

/** Restore an unrecognised message if its manually saved payment is undone. */
export function restoreUnrecognised(db: Db, id: number) {
  db.update(sourceEvent)
    .set({ status: "unrecognised", reason: null, paymentId: null })
    .where(eq(sourceEvent.id, id))
    .run();
}

/** Delete every stored message text (Settings). Payments stay; old messages can no longer be re-parsed. */
export function purgeMessageText(db: Db) {
  db.update(sourceEvent).set({ rawText: null }).run();
}

export function setPaymentKind(db: Db, id: number, kind: PaymentRow["kind"], now = Date.now()) {
  db.update(payment).set({ kind, updatedAt: now }).where(eq(payment.id, id)).run();
}

/** Classifies an incoming credit payment from the Tag sheet. */
export function tagCreditChoice(
  db: Db,
  id: number,
  choice: "refund" | "friend_paid_back" | "money_received" | "self_transfer" | "ignore",
  now = Date.now(),
) {
  if (choice === "ignore") {
    db.update(payment).set({ status: "ignored", updatedAt: now }).where(eq(payment.id, id)).run();
    return;
  }
  const kind: PaymentRow["kind"] =
    choice === "refund"
      ? "refund"
      : choice === "friend_paid_back"
        ? "reimbursable"
        : choice === "self_transfer"
          ? "self_transfer"
          : "spend";
  db.update(payment).set({ kind, status: "tagged", updatedAt: now }).where(eq(payment.id, id)).run();
}

export const POSSIBLE_DUP_WINDOW_MS = 24 * 60 * 60_000;
const DISMISSED_DUPS_KEY = "dup.dismissedPairs";

function readDismissedDupPairs(db: Db): Set<string> {
  try {
    const raw = JSON.parse(getSetting(db, DISMISSED_DUPS_KEY, "[]")) as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function dupPairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function dismissDuplicatePair(db: Db, idA: number, idB: number): void {
  const set = readDismissedDupPairs(db);
  set.add(dupPairKey(idA, idB));
  setSetting(db, DISMISSED_DUPS_KEY, JSON.stringify([...set].slice(-200)));
}

/** Finds non-dismissed same-amount, same-direction payments within 24 hours for review. */
export function findPossibleDuplicatePayments(db: Db, paymentId: number): PaymentRow[] {
  const target = db.select().from(payment).where(eq(payment.id, paymentId)).get();
  if (!target) return [];
  const dismissed = readDismissedDupPairs(db);
  const candidates = db
    .select({ id: payment.id })
    .from(payment)
    .where(
      and(
        ne(payment.id, paymentId),
        eq(payment.amountPaise, target.amountPaise),
        eq(payment.direction, target.direction),
        gte(payment.occurredAt, target.occurredAt - POSSIBLE_DUP_WINDOW_MS),
        lte(payment.occurredAt, target.occurredAt + POSSIBLE_DUP_WINDOW_MS),
      ),
    )
    .all()
    .filter((c) => !dismissed.has(dupPairKey(paymentId, c.id)));
  return candidates.map((c) => getPayment(db, c.id)).filter((r): r is PaymentRow => Boolean(r));
}

/** Soft pre-save duplicate check for Add payment: same amount + direction on the same IST day. */
export function findTodayDuplicate(
  db: Db,
  amountPaise: number,
  direction: "debit" | "credit",
  now = Date.now(),
): PaymentRow | null {
  if (!amountPaise || amountPaise <= 0) return null;
  const todayKey = istDayKey(now);
  const row = db
    .select({ id: payment.id, occurredAt: payment.occurredAt })
    .from(payment)
    .where(
      and(
        eq(payment.amountPaise, amountPaise),
        eq(payment.direction, direction),
        gte(payment.occurredAt, now - POSSIBLE_DUP_WINDOW_MS),
        lte(payment.occurredAt, now + POSSIBLE_DUP_WINDOW_MS),
      ),
    )
    .all()
    .find((r) => istDayKey(r.occurredAt) === todayKey);
  return row ? (getPayment(db, row.id) ?? null) : null;
}

/** Atomically merges `dropId` into `keepId`, keeping source events, fuller payee name, and tags. */
export function mergeDuplicatePayments(db: Db, keepId: number, dropId: number, now = Date.now()): void {
  if (keepId === dropId) return;
  db.transaction((tx) => {
    const keep = tx.select().from(payment).where(eq(payment.id, keepId)).get();
    const drop = tx.select().from(payment).where(eq(payment.id, dropId)).get();
    if (!keep || !drop) return;

    const keepPayee = keep.rawPayee?.trim() ?? "";
    const dropPayee = drop.rawPayee?.trim() ?? "";
    const bestPayee =
      dropPayee.length > keepPayee.length &&
      (!keepPayee || dropPayee.toLowerCase().startsWith(keepPayee.toLowerCase()))
        ? dropPayee
        : keepPayee || dropPayee || null;

    tx.update(sourceEvent).set({ paymentId: keepId }).where(eq(sourceEvent.paymentId, dropId)).run();
    tx.update(payment).set({ transferPeerId: null }).where(eq(payment.transferPeerId, dropId)).run();
    tx.update(payment).set({ linkedPaymentId: keepId }).where(eq(payment.linkedPaymentId, dropId)).run();

    const keepLines = tx.select({ id: itemLine.id }).from(itemLine).where(eq(itemLine.paymentId, keepId)).all();
    if (keepLines.length === 0) {
      tx.update(itemLine).set({ paymentId: keepId }).where(eq(itemLine.paymentId, dropId)).run();
    }

    tx.update(payment)
      .set({
        upiRef: keep.upiRef ?? drop.upiRef,
        upiApp: keep.upiApp ?? drop.upiApp,
        accountId: keep.accountId ?? drop.accountId,
        shopId: keep.shopId ?? drop.shopId,
        rawPayee: bestPayee,
        rawUpiId: keep.rawUpiId ?? drop.rawUpiId,
        status: keep.status === "tagged" ? "tagged" : drop.status === "tagged" ? "tagged" : keep.status,
        note: keep.note ?? drop.note,
        updatedAt: now,
      })
      .where(eq(payment.id, keepId))
      .run();

    tx.delete(payment).where(eq(payment.id, dropId)).run();
    refreshSearch(tx, [keepId]);
  });
}

export const transferPairKey = (a: number | null, b: number | null) =>
  `transfer.pair.${[a ?? 0, b ?? 0].sort((x, y) => x - y).join("-")}`;

/**
 * Answer "Is this a move between your own accounts?" for a suggested pair (B7). The answer is
 * remembered for that pair of accounts, so it's asked once (edge 5).
 */
export function confirmTransferPair(db: Db, paymentId: number, isTransfer: boolean, now = Date.now()) {
  db.transaction((tx) => {
    const p = tx.select().from(payment).where(eq(payment.id, paymentId)).get();
    if (!p?.transferPeerId) return;
    const peer = tx.select().from(payment).where(eq(payment.id, p.transferPeerId)).get();
    const ids = [p.id, ...(peer ? [peer.id] : [])];
    tx.update(payment)
      .set(isTransfer ? { kind: "self_transfer", updatedAt: now } : { transferPeerId: null, updatedAt: now })
      .where(inArray(payment.id, ids))
      .run();
    setSetting(tx, transferPairKey(p.accountId, peer?.accountId ?? null), isTransfer ? "yes" : "no");
  });
}

export function listAccounts(db: Db) {
  return db.select().from(account).orderBy(account.bank, account.last4).all();
}

// ---------------------------------------------------------------------------------------------
// Tagging (Tag sheet, UX-PRINCIPLES §2.1): 3 suggestions + More; one tap tags; Undo untags
// ---------------------------------------------------------------------------------------------

export type TagSuggestion = { itemId: number; name: string; category: string | null; preselect: boolean };

/**
 * Exactly up to 3 item suggestions for a payment: shop memory (by amount, then overall), then the
 * person's recent items, then starter defaults for the amount band. Never the same item twice.
 */
export function tagSuggestions(db: Db, paymentId: number, limit = 3): TagSuggestion[] {
  const p = db.select().from(payment).where(eq(payment.id, paymentId)).get();
  if (!p) return [];
  const out: TagSuggestion[] = [];
  const seen = new Set<number>();
  const catOf = (itemId: number) =>
    db
      .select({ name: category.name })
      .from(item)
      .leftJoin(category, eq(category.id, item.categoryId))
      .where(eq(item.id, itemId))
      .get()?.name ?? null;
  const push = (itemId: number, name: string, preselect = false) => {
    if (seen.has(itemId) || out.length >= limit) return;
    seen.add(itemId);
    out.push({ itemId, name, category: catOf(itemId), preselect });
  };
  if (p.shopId) for (const s of suggestItems(db, p.shopId, p.amountPaise)) push(s.itemId, s.name, s.preselect);
  const recent = db.all<{ itemId: number; name: string }>(sql`
    select l.item_id as itemId, i.name as name from item_line l
    join item i on i.id = l.item_id join payment q on q.id = l.payment_id
    where i.archived = 0 group by l.item_id order by max(q.occurred_at) desc limit 6`);
  for (const r of recent) push(r.itemId, r.name);
  for (const name of starterByAmount(p.amountPaise)) {
    const found = db
      .select({ id: item.id, name: item.name })
      .from(item)
      .where(and(sql`lower(${item.name}) = lower(${name})`, eq(item.archived, false)))
      .get();
    if (found) push(found.id, found.name);
  }
  return out;
}

function recordPaymentStatCredits(
  tx: Db,
  paymentId: number,
  shopId: number | null,
  amountPaise: number,
  itemIds: number[],
  now: number,
) {
  if (!shopId || !itemIds.length) return;
  const bucket = amountBucket(amountPaise);
  for (const itemId of itemIds) {
    tx.insert(shopItemStat)
      .values({ shopId, itemId, amountBucket: bucket, timesChosen: 1, lastChosenAt: now })
      .onConflictDoUpdate({
        target: [shopItemStat.shopId, shopItemStat.itemId, shopItemStat.amountBucket],
        set: { timesChosen: sql`${shopItemStat.timesChosen} + 1`, lastChosenAt: now },
      })
      .run();
    tx.insert(shopItemStatCredit)
      .values({ paymentId, shopId, itemId, amountBucket: bucket, credits: 1 })
      .onConflictDoUpdate({
        target: [
          shopItemStatCredit.paymentId,
          shopItemStatCredit.shopId,
          shopItemStatCredit.itemId,
          shopItemStatCredit.amountBucket,
        ],
        set: { credits: sql`${shopItemStatCredit.credits} + 1` },
      })
      .run();
  }
}

function revokePaymentStatCredits(tx: Db, paymentId: number) {
  const rows = tx
    .select({
      shopId: shopItemStatCredit.shopId,
      itemId: shopItemStatCredit.itemId,
      amountBucket: shopItemStatCredit.amountBucket,
      credits: shopItemStatCredit.credits,
    })
    .from(shopItemStatCredit)
    .where(eq(shopItemStatCredit.paymentId, paymentId))
    .all();
  if (!rows.length) return;
  for (const row of rows) {
    tx.run(sql`update shop_item_stat set times_chosen = max(times_chosen - ${row.credits}, 0)
               where shop_id = ${row.shopId} and item_id = ${row.itemId} and amount_bucket = ${row.amountBucket}`);
    tx.run(sql`delete from shop_item_stat
               where shop_id = ${row.shopId} and item_id = ${row.itemId} and amount_bucket = ${row.amountBucket} and times_chosen <= 0`);
  }
  tx.delete(shopItemStatCredit).where(eq(shopItemStatCredit.paymentId, paymentId)).run();
}

/** One-tap tag: the items share the payment total evenly; shop memory learns (RV-4 / C2). */
export function tagPayment(db: Db, paymentId: number, itemIds: number[], now = Date.now()) {
  const ids = [...new Set(itemIds)];
  if (!ids.length) throw new InputError("Pick what it was");
  db.transaction((tx) => {
    const p = tx.select().from(payment).where(eq(payment.id, paymentId)).get();
    if (!p) throw new InputError("That payment no longer exists");
    revokePaymentStatCredits(tx, paymentId);
    const parts = splitEvenly(p.amountPaise, ids.length);
    tx.delete(itemLine).where(eq(itemLine.paymentId, paymentId)).run();
    writeLines(
      tx,
      paymentId,
      ids.map((itemId, i) => ({ itemId, amountPaise: parts[i] })),
    );
    tx.update(payment)
      .set({ discountPaise: 0, autoRuleId: null, status: "tagged", updatedAt: now })
      .where(eq(payment.id, paymentId))
      .run();
    recordPaymentStatCredits(tx, paymentId, p.shopId, p.amountPaise, ids, now);
    refreshSearch(tx, [paymentId]);
  });
}

/** Undo for a one-tap tag: back to untagged, and shop memory forgets only what this payment credited. */
export function untagPayment(db: Db, paymentId: number, now = Date.now()) {
  db.transaction((tx) => {
    const p = tx.select().from(payment).where(eq(payment.id, paymentId)).get();
    if (!p) return;
    tx.delete(itemLine).where(eq(itemLine.paymentId, paymentId)).run();
    tx.update(payment)
      .set({ status: "untagged", discountPaise: 0, autoRuleId: null, updatedAt: now })
      .where(eq(payment.id, paymentId))
      .run();
    revokePaymentStatCredits(tx, paymentId);
    refreshSearch(tx, [paymentId]);
  });
}

/** Payments still waiting to be tagged (Home's To-tag card), newest first. Transfers and refunds don't count. */
export function listToTag(db: Db, limit = 3) {
  const rows = db
    .select(paymentColumns)
    .from(payment)
    .leftJoin(shop, eq(shop.id, payment.shopId))
    .where(and(eq(payment.status, "untagged"), eq(payment.direction, "debit"), eq(payment.kind, "spend")))
    .orderBy(desc(payment.occurredAt), desc(payment.id))
    .limit(limit)
    .all();
  return attachLines(db, rows);
}

export const countToTag = (db: Db) =>
  Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(payment)
      .where(and(eq(payment.status, "untagged"), eq(payment.direction, "debit"), eq(payment.kind, "spend")))
      .get()?.n ?? 0,
  );

/** How often and how recently each item was picked, for the More sheet's Recent row and ordering. */
export function itemUsage(db: Db) {
  const rows = db.all<{ itemId: number; uses: number; lastAt: number }>(sql`
    select l.item_id as itemId, count(*) as uses, max(p.occurred_at) as lastAt
    from item_line l join payment p on p.id = l.payment_id
    where l.item_id is not null group by l.item_id`);
  return new Map(rows.map((r) => [r.itemId, { uses: Number(r.uses), lastAt: Number(r.lastAt) }]));
}

// ---------------------------------------------------------------------------------------------
// Phase C: Skip (C4), Auto-tag rules (C3), Paid for someone else / Owed to me (C6)
// ---------------------------------------------------------------------------------------------

export const AUTO_RULE_THRESHOLD = AUTO_TAG_OFFER_STREAK;

export function skipPayment(db: Db, id: number, now = Date.now()) {
  db.update(payment).set({ status: "ignored", updatedAt: now }).where(eq(payment.id, id)).run();
}

export function unskipPayment(db: Db, id: number, now = Date.now()) {
  db.update(payment).set({ status: "untagged", updatedAt: now }).where(eq(payment.id, id)).run();
}

export type AutoRuleRow = {
  id: number;
  shopId: number;
  shopName: string;
  amountPaise: number;
  itemId: number;
  itemName: string;
  enabled: boolean;
  createdAt: number;
};

export function matchAutoRule(db: Db, shopId: number | null, amountPaise: number) {
  if (!shopId) return null;
  return (
    db
      .select({ id: autoRule.id, itemId: autoRule.itemId })
      .from(autoRule)
      .where(and(eq(autoRule.shopId, shopId), eq(autoRule.amountPaise, amountPaise), eq(autoRule.enabled, true)))
      .get() ?? null
  );
}

/** True when the same item was picked at least 10 times at this shop and exact amount and no rule exists yet (C3). */
export function shouldOfferAutoRule(db: Db, shopId: number | null, amountPaise: number, itemId: number): boolean {
  if (!shopId) return false;
  const existing = db
    .select({ id: autoRule.id })
    .from(autoRule)
    .where(and(eq(autoRule.shopId, shopId), eq(autoRule.amountPaise, amountPaise)))
    .get();
  if (existing) return false;
  return exactPicks(db, shopId, amountPaise, itemId) >= AUTO_RULE_THRESHOLD;
}

export function createAutoRule(db: Db, shopId: number, amountPaise: number, itemId: number, now = Date.now()): number {
  return db
    .insert(autoRule)
    .values({ shopId, amountPaise, itemId, enabled: true, createdAt: now })
    .onConflictDoUpdate({
      target: [autoRule.shopId, autoRule.amountPaise],
      set: { itemId, enabled: true },
    })
    .returning({ id: autoRule.id })
    .get().id;
}

export function listAutoRules(db: Db): AutoRuleRow[] {
  return db
    .select({
      id: autoRule.id,
      shopId: autoRule.shopId,
      shopName: shop.displayName,
      amountPaise: autoRule.amountPaise,
      itemId: autoRule.itemId,
      itemName: item.name,
      enabled: autoRule.enabled,
      createdAt: autoRule.createdAt,
    })
    .from(autoRule)
    .innerJoin(shop, eq(shop.id, autoRule.shopId))
    .innerJoin(item, eq(item.id, autoRule.itemId))
    .orderBy(desc(autoRule.createdAt))
    .all();
}

export function toggleAutoRule(db: Db, id: number, enabled: boolean) {
  db.update(autoRule).set({ enabled }).where(eq(autoRule.id, id)).run();
}

export function deleteAutoRule(db: Db, id: number) {
  db.transaction((tx) => {
    tx.update(payment).set({ autoRuleId: null }).where(eq(payment.autoRuleId, id)).run();
    tx.delete(autoRule).where(eq(autoRule.id, id)).run();
  });
}

export type SplitUndoSnapshot = {
  amountPaise: number;
  discountPaise: number;
  autoRuleId: number | null;
  kind: "spend" | "self_transfer" | "refund" | "paid_for_other" | "reimbursable";
  paidForName: string | null;
  settledAt: number | null;
  status: "untagged" | "tagged" | "ignored";
};

export type SplitShareInput = {
  personName?: string | null;
  amountPaise: number;
};

/**
 * Marks a payment as paid for someone else or reimbursable (PRD C6, edges 14, 15, 27).
 * If `mySharePaise` is between 1 and `amountPaise - 1`, splits off the owed share(s) into linked rows
 * so own-spend keeps only `mySharePaise`.
 */
export function markPaidForOther(
  db: Db,
  paymentId: number,
  opts: {
    kind: "paid_for_other" | "reimbursable";
    personName?: string | null;
    mySharePaise?: number | null;
    shares?: SplitShareInput[];
  },
  now = Date.now(),
): { createdIds: number[]; previousState: SplitUndoSnapshot } {
  const person = opts.personName?.trim() ? opts.personName.trim().slice(0, 80) : null;
  return db.transaction((tx) => {
    const p = tx.select().from(payment).where(eq(payment.id, paymentId)).get();
    if (!p) throw new InputError("That payment no longer exists");
    const previousState: SplitUndoSnapshot = {
      amountPaise: p.amountPaise,
      discountPaise: p.discountPaise,
      autoRuleId: p.autoRuleId,
      kind: p.kind,
      paidForName: p.paidForName,
      settledAt: p.settledAt,
      status: p.status,
    };

    const share = opts.mySharePaise;
    if (share !== undefined && share !== null) {
      if (!Number.isInteger(share) || share <= 0 || share >= p.amountPaise) {
        throw new InputError("Your share must be greater than zero and less than the payment total");
      }
      const owedTotalPaise = p.amountPaise - share;
      const lines = tx.select().from(itemLine).where(eq(itemLine.paymentId, paymentId)).all();
      if (lines.length > 0) {
        throw new InputError("Items stay as bought. Split a payment before tagging items.");
      }

      const shares: { personName: string | null; amountPaise: number }[] =
        opts.shares && opts.shares.length > 0
          ? opts.shares.map((s) => ({
              personName: s.personName?.trim() ? s.personName.trim().slice(0, 80) : null,
              amountPaise: s.amountPaise,
            }))
          : [{ personName: person, amountPaise: owedTotalPaise }];

      if (shares.some((s) => !Number.isInteger(s.amountPaise) || s.amountPaise <= 0)) {
        throw new InputError("Each split share must be greater than zero");
      }
      const sharesSum = shares.reduce((acc, s) => acc + s.amountPaise, 0);
      if (sharesSum !== owedTotalPaise) {
        throw new InputError("Split shares must add up to the payment total");
      }

      const ownStatus: "tagged" | "untagged" | "ignored" = p.status === "ignored" ? "ignored" : "tagged";
      tx.update(payment)
        .set({ amountPaise: share, discountPaise: 0, autoRuleId: null, kind: "spend", status: ownStatus, updatedAt: now })
        .where(eq(payment.id, paymentId))
        .run();

      const createdIds: number[] = [];
      for (const s of shares) {
        const owedId = tx
          .insert(payment)
          .values({
            amountPaise: s.amountPaise,
            direction: "debit",
            occurredAt: p.occurredAt,
            shopId: p.shopId,
            upiApp: p.upiApp,
            accountId: p.accountId,
            status: "tagged",
            kind: opts.kind,
            paidForName: s.personName,
            note: p.note,
            source: p.source,
            linkedPaymentId: p.id,
            rawPayee: p.rawPayee,
            rawUpiId: p.rawUpiId,
            createdAt: now,
            updatedAt: now,
          })
          .returning({ id: payment.id })
          .get().id;
        createdIds.push(owedId);
      }
      refreshSearch(tx, [paymentId, ...createdIds]);
      return { createdIds, previousState };
    }

    tx.update(payment)
      .set({
        kind: opts.kind,
        paidForName: person,
        settledAt: null,
        status: p.status === "untagged" ? "tagged" : p.status,
        updatedAt: now,
      })
      .where(eq(payment.id, paymentId))
      .run();
    refreshSearch(tx, [paymentId]);
    return { createdIds: [], previousState };
  });
}

export function undoPaidForOtherSplit(
  db: Db,
  paymentId: number,
  previousState: SplitUndoSnapshot,
  createdIds: number[],
  now = Date.now(),
) {
  db.transaction((tx) => {
    for (const cid of createdIds) {
      tx.run(sql`delete from payment_fts where docid = ${cid}`);
      tx.delete(payment).where(eq(payment.id, cid)).run();
    }
    tx.update(payment)
      .set({
        amountPaise: previousState.amountPaise,
        discountPaise: previousState.discountPaise,
        autoRuleId: previousState.autoRuleId,
        kind: previousState.kind,
        paidForName: previousState.paidForName,
        settledAt: previousState.settledAt,
        status: previousState.status,
        updatedAt: now,
      })
      .where(eq(payment.id, paymentId))
      .run();
    refreshSearch(tx, [paymentId]);
  });
}

export function listOwedToMe(db: Db): { rows: PaymentRow[]; totalPaise: number } {
  const rows = db
    .select(paymentColumns)
    .from(payment)
    .leftJoin(shop, eq(shop.id, payment.shopId))
    .where(and(inArray(payment.kind, ["paid_for_other", "reimbursable"]), sql`${payment.settledAt} is null`))
    .orderBy(desc(payment.occurredAt), desc(payment.id))
    .all();
  const full = attachLines(db, rows);
  const totalPaise = full.reduce((s, r) => s + r.amountPaise, 0);
  return { rows: full, totalPaise };
}

export function settleOwedPayment(db: Db, id: number, now = Date.now()) {
  db.update(payment).set({ settledAt: now, updatedAt: now }).where(eq(payment.id, id)).run();
}

export function unsettleOwedPayment(db: Db, id: number, now = Date.now()) {
  db.update(payment).set({ settledAt: null, updatedAt: now }).where(eq(payment.id, id)).run();
}

/** Finds unsettled owed payments that likely correspond to an incoming credit from the same person (edge 14). */
export function matchingOwedForCredit(db: Db, creditPaymentId: number): PaymentRow[] {
  const c = getPayment(db, creditPaymentId);
  if (!c || c.direction !== "credit") return [];
  const { rows } = listOwedToMe(db);
  const needle = (c.shopName ?? c.rawPayee ?? "").trim().toLowerCase();
  return rows.filter((o) => {
    const person = (o.paidForName ?? o.shopName ?? "").trim().toLowerCase();
    if (needle && person && (person.includes(needle) || needle.includes(person))) return true;
    return o.amountPaise === c.amountPaise && Math.abs(c.occurredAt - o.occurredAt) <= 30 * 86_400_000;
  });
}

// ---------------------------------------------------------------------------------------------
// Phase E: Items breakdowns (E1), Item detail & shop price history (E2), Habit goals (E3), Recap (E4)
// ---------------------------------------------------------------------------------------------

export const countTaggedPayments = (db: Db): number =>
  Number(
    db
      .select({ n: sql<number>`count(*)` })
      .from(payment)
      .where(eq(payment.status, "tagged"))
      .get()?.n ?? 0,
  );

export type ItemBreakdown = {
  totalSpendPaise: number;
  deliveryHandlingPaise: number;
  byItem: { id: number; name: string; categoryName: string | null; totalPaise: number; count: number; qty: number }[];
  byCategory: { id: number; name: string; totalPaise: number; count: number }[];
  byShop: { id: number; name: string; totalPaise: number; count: number }[];
  byApp: { app: string; totalPaise: number; count: number }[];
};

const DELIVERY_HANDLING_FEE_RE =
  /\b(?:delivery\s*(?:fee|charge|charges|partner)|handling\s*(?:fee|charge|charges)|platform\s*(?:fee|charge)|pack(?:ing|aging)\s*(?:fee|charge|charges)|small\s*cart\s*(?:fee|charge)|rain\s*(?:fee|surge|charge)|surge\s*(?:fee|charge)|late\s*night\s*fee)\b/i;

export function itemBreakdowns(db: Db, monthOffset = 0, now = Date.now()): ItemBreakdown {
  const { from, to } = monthRange(now, monthOffset);
  const inMonth = and(isOwnSpend, gte(payment.occurredAt, from), lt(payment.occurredAt, to));

  const totalSpendPaise = Number(
    db
      .select({ s: sql<number>`coalesce(sum(${payment.amountPaise}), 0)` })
      .from(payment)
      .where(inMonth)
      .get()?.s ?? 0,
  );

  const itemRows = netSpendLines(db, from, to);
  let deliveryHandlingPaise = 0;
  const itemTotals = new Map<
    number,
    { name: string; categoryName: string | null; totalPaise: number; count: number; qty: number; paymentIds: Set<number> }
  >();
  const categoryTotals = new Map<number, { name: string; totalPaise: number; paymentIds: Set<number> }>();
  for (const line of itemRows) {
    if (line.itemName && DELIVERY_HANDLING_FEE_RE.test(line.itemName)) {
      deliveryHandlingPaise += line.amountPaise;
    }
    if (line.itemId !== null && line.itemName !== null) {
      const current = itemTotals.get(line.itemId) ?? {
        name: line.itemName,
        categoryName: line.categoryName,
        totalPaise: 0,
        count: 0,
        qty: 0,
        paymentIds: new Set<number>(),
      };
      current.totalPaise += line.amountPaise;
      current.qty += line.qty;
      current.paymentIds.add(line.paymentId);
      itemTotals.set(line.itemId, current);
    }
    if (line.categoryId !== null && line.categoryName !== null) {
      const current = categoryTotals.get(line.categoryId) ?? {
        name: line.categoryName,
        totalPaise: 0,
        paymentIds: new Set<number>(),
      };
      current.totalPaise += line.amountPaise;
      current.paymentIds.add(line.paymentId);
      categoryTotals.set(line.categoryId, current);
    }
  }
  const byItem = [...itemTotals.entries()]
    .map(([id, value]) => ({ ...value, id, count: value.paymentIds.size }))
    .sort((a, b) => b.totalPaise - a.totalPaise)
    .map(({ paymentIds: _paymentIds, ...value }) => value);
  const byCategory = [...categoryTotals.entries()]
    .map(([id, value]) => ({ ...value, id, count: value.paymentIds.size }))
    .sort((a, b) => b.totalPaise - a.totalPaise)
    .map(({ paymentIds: _paymentIds, ...value }) => value);

  const byShop = db
    .select({
      id: shop.id,
      name: shop.displayName,
      totalPaise: sql<number>`sum(${payment.amountPaise})`,
      count: sql<number>`count(*)`,
    })
    .from(payment)
    .innerJoin(shop, eq(shop.id, payment.shopId))
    .where(inMonth)
    .groupBy(shop.id)
    .orderBy(sql`sum(${payment.amountPaise}) desc`)
    .all()
    .map((r) => ({ ...r, totalPaise: Number(r.totalPaise), count: Number(r.count) }));

  const byApp = db
    .select({
      app: sql<string>`coalesce(${payment.upiApp}, 'other')`,
      totalPaise: sql<number>`sum(${payment.amountPaise})`,
      count: sql<number>`count(*)`,
    })
    .from(payment)
    .where(inMonth)
    .groupBy(sql`coalesce(${payment.upiApp}, 'other')`)
    .orderBy(sql`sum(${payment.amountPaise}) desc`)
    .all()
    .map((r) => ({ ...r, totalPaise: Number(r.totalPaise), count: Number(r.count) }));

  return { totalSpendPaise, deliveryHandlingPaise, byItem, byCategory, byShop, byApp };
}

export type ItemDetailData = {
  item: { id: number; name: string; categoryId: number | null; categoryName: string | null; unit: string | null };
  thisMonth: { totalPaise: number; count: number; qty: number; avgPaise: number };
  sixMonths: { offset: number; totalPaise: number; count: number; qty: number }[];
  shops: {
    shopId: number;
    shopName: string;
    count: number;
    qty: number;
    avgUnitPaise: number;
    lastPaise: number;
    lastAt: number;
  }[];
};

export function itemDetail(db: Db, itemId: number, now = Date.now()): ItemDetailData | null {
  const row = db
    .select({
      id: item.id,
      name: item.name,
      categoryId: item.categoryId,
      categoryName: category.name,
      unit: item.unit,
    })
    .from(item)
    .leftJoin(category, eq(category.id, item.categoryId))
    .where(eq(item.id, itemId))
    .get();
  if (!row) return null;

  const trendStart = monthRange(now, -5).from;
  const trendEnd = monthRange(now, 0).to;
  const trendPaymentIds = db
    .selectDistinct({ id: itemLine.paymentId })
    .from(itemLine)
    .innerJoin(payment, eq(payment.id, itemLine.paymentId))
    .where(and(eq(itemLine.itemId, itemId), isOwnSpend, gte(payment.occurredAt, trendStart), lt(payment.occurredAt, trendEnd)))
    .all()
    .map((entry) => entry.id);
  const trendLines = netSpendLines(db, trendStart, trendEnd, trendPaymentIds).filter((line) => line.itemId === itemId);
  const sixMonths: ItemDetailData["sixMonths"] = [];
  for (let offset = -5; offset <= 0; offset++) {
    const { from, to } = monthRange(now, offset);
    const lines = trendLines.filter((line) => line.occurredAt >= from && line.occurredAt < to);
    sixMonths.push({
      offset,
      totalPaise: lines.reduce((sum, line) => sum + line.amountPaise, 0),
      count: new Set(lines.map((line) => line.paymentId)).size,
      qty: lines.reduce((sum, line) => sum + line.qty, 0),
    });
  }

  const cur = sixMonths[sixMonths.length - 1];
  const avgPaise = cur.qty > 0 ? Math.round(cur.totalPaise / cur.qty) : 0;

  const shopPaymentIds = db
    .selectDistinct({ id: itemLine.paymentId })
    .from(itemLine)
    .innerJoin(payment, eq(payment.id, itemLine.paymentId))
    .where(and(eq(itemLine.itemId, itemId), isOwnSpend))
    .all()
    .map((entry) => entry.id);
  const shopRows = netSpendLines(db, undefined, undefined, shopPaymentIds)
    .filter((line) => line.itemId === itemId && line.shopId !== null && line.shopName !== null)
    .sort((a, b) => b.occurredAt - a.occurredAt || b.id - a.id)
    .map((line) => ({
      shopId: line.shopId!,
      shopName: line.shopName!,
      amountPaise: line.amountPaise,
      qty: line.qty,
      occurredAt: line.occurredAt,
    }));

  const shopMap = new Map<
    number,
    {
      shopId: number;
      shopName: string;
      count: number;
      totalPaise: number;
      qty: number;
      lastPaise: number;
      lastAt: number;
    }
  >();
  for (const r of shopRows) {
    const unitPrice = Math.round(r.amountPaise / Math.max(1, r.qty));
    const prev = shopMap.get(r.shopId);
    if (!prev) {
      shopMap.set(r.shopId, {
        shopId: r.shopId,
        shopName: r.shopName,
        count: 1,
        totalPaise: r.amountPaise,
        qty: r.qty,
        lastPaise: unitPrice,
        lastAt: r.occurredAt,
      });
    } else {
      prev.count += 1;
      prev.totalPaise += r.amountPaise;
      prev.qty += r.qty;
    }
  }
  const shops = [...shopMap.values()]
    .map((s) => ({
      shopId: s.shopId,
      shopName: s.shopName,
      count: s.count,
      qty: s.qty,
      avgUnitPaise: Math.round(s.totalPaise / Math.max(1, s.qty)),
      lastPaise: s.lastPaise,
      lastAt: s.lastAt,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    item: row,
    thisMonth: { totalPaise: cur.totalPaise, count: cur.count, qty: cur.qty, avgPaise },
    sixMonths,
    shops,
  };
}

export type GoalRow = {
  id: number;
  itemId: number | null;
  categoryId: number | null;
  name: string;
  categoryName: string | null;
  limitPaise: number | null;
  limitCount: number | null;
  spentPaise: number;
  count: number;
  qty: number;
};

export function upsertGoal(
  db: Db,
  input: {
    itemId?: number | null;
    categoryId?: number | null;
    limitPaise?: number | null;
    limitCount?: number | null;
  },
  now = Date.now(),
): number {
  const itemId = input.itemId ?? null;
  const categoryId = itemId ? null : (input.categoryId ?? null);
  if (!itemId && !categoryId) throw new InputError("Pick an item or category");
  const limitPaise = input.limitPaise && input.limitPaise > 0 ? Math.round(input.limitPaise) : null;
  const limitCount = input.limitCount && input.limitCount > 0 ? Math.round(input.limitCount) : null;
  if (!limitPaise && !limitCount) throw new InputError("Enter a monthly limit");

  const existing = db
    .select({ id: goal.id })
    .from(goal)
    .where(itemId ? eq(goal.itemId, itemId) : eq(goal.categoryId, categoryId!))
    .get();
  if (existing) {
    db.update(goal).set({ limitPaise, limitCount, updatedAt: now }).where(eq(goal.id, existing.id)).run();
    return existing.id;
  }
  return db
    .insert(goal)
    .values({ itemId, categoryId, limitPaise, limitCount, createdAt: now, updatedAt: now })
    .returning({ id: goal.id })
    .get().id;
}

export function deleteGoal(db: Db, id: number) {
  db.delete(goal).where(eq(goal.id, id)).run();
}

export function listGoalsWithProgress(db: Db, now = Date.now()): GoalRow[] {
  const { from, to } = monthRange(now, 0);
  const goals = db
    .select({
      id: goal.id,
      itemId: goal.itemId,
      categoryId: goal.categoryId,
      limitPaise: goal.limitPaise,
      limitCount: goal.limitCount,
      itemName: item.name,
      categoryName: category.name,
    })
    .from(goal)
    .leftJoin(item, eq(item.id, goal.itemId))
    .leftJoin(category, eq(category.id, sql`coalesce(${goal.categoryId}, ${item.categoryId})`))
    .orderBy(desc(goal.updatedAt))
    .all();
  const spendLines = netSpendLines(db, from, to);

  return goals.map((g) => {
    const lines = spendLines.filter((line) =>
      g.itemId ? line.itemId === g.itemId : line.categoryId === g.categoryId,
    );
    return {
      id: g.id,
      itemId: g.itemId,
      categoryId: g.categoryId,
      name: g.itemName ?? g.categoryName ?? "Goal",
      categoryName: g.categoryName,
      limitPaise: g.limitPaise,
      limitCount: g.limitCount,
      spentPaise: lines.reduce((sum, line) => sum + line.amountPaise, 0),
      count: new Set(lines.map((line) => line.paymentId)).size,
      qty: lines.reduce((sum, line) => sum + line.qty, 0),
    };
  });
}

export type MonthlyRecap = {
  monthOffset: number;
  totalPaise: number;
  prevTotalPaise: number;
  paymentCount: number;
  taggedCount: number;
  topItems: { id: number; name: string; categoryName: string | null; totalPaise: number; count: number }[];
  biggestDrop: {
    name: string;
    categoryName: string | null;
    prevPaise: number;
    curPaise: number;
    savedPaise: number;
  } | null;
  owedUnsettledPaise: number;
  owedCount: number;
  deliveryHandlingPaise: number;
  topShop: { id: number; name: string; totalPaise: number; count: number } | null;
  topApp: { app: string; totalPaise: number; count: number } | null;
  receivedPaise: number;
};

export function getHomeSnapshot(
  db: Db,
  now: number,
  monthOffset: number,
  recentRowsCount: number,
  toTagRowsCount: number,
) {
  const totalPayments = countPayments(db);
  const summary = monthSummary(db, now, monthOffset, recentRowsCount + toTagRowsCount);
  const prevSummary = summary.lastMonthPaise > 0 ? monthSummary(db, now, monthOffset - 1) : null;
  const toTagCount = countToTag(db);
  const toTagRaw = listToTag(db, toTagRowsCount);
  const tops = new Map(toTagRaw.map((p) => [p.id, tagSuggestions(db, p.id, 1)[0] ?? null]));
  const owed = listOwedToMe(db);
  const gapSignals = getSmsGapSignals(db);
  return { totalPayments, summary, prevSummary, toTagCount, toTagRaw, tops, owed, gapSignals };
}

export function monthlyRecap(db: Db, monthOffset = 0, now = Date.now()): MonthlyRecap {
  const curRange = monthRange(now, monthOffset);
  const cur = itemBreakdowns(db, monthOffset, now);
  const prev = itemBreakdowns(db, monthOffset - 1, now);

  const counts = db
    .select({
      total: sql<number>`count(*)`,
      tagged: sql<number>`coalesce(sum(case when ${payment.status} = 'tagged' then 1 else 0 end), 0)`,
    })
    .from(payment)
    .where(and(isOwnSpend, gte(payment.occurredAt, curRange.from), lt(payment.occurredAt, curRange.to)))
    .get();

  const curByItem = new Map(cur.byItem.map((i) => [i.id, i.totalPaise]));
  let biggestDrop: MonthlyRecap["biggestDrop"] = null;
  for (const prevItem of prev.byItem) {
    const curPaise = curByItem.get(prevItem.id) ?? 0;
    const savedPaise = prevItem.totalPaise - curPaise;
    if (savedPaise > 0 && (!biggestDrop || savedPaise > biggestDrop.savedPaise)) {
      biggestDrop = {
        name: prevItem.name,
        categoryName: prevItem.categoryName,
        prevPaise: prevItem.totalPaise,
        curPaise,
        savedPaise,
      };
    }
  }

  const receivedRow = db
    .select({ total: sql<number>`coalesce(sum(${payment.amountPaise}), 0)` })
    .from(payment)
    .where(
      and(
        eq(payment.direction, "credit"),
        eq(payment.kind, "spend"),
        gte(payment.occurredAt, curRange.from),
        lt(payment.occurredAt, curRange.to),
      ),
    )
    .get();

  const owed = listOwedToMe(db);
  return {
    monthOffset,
    totalPaise: cur.totalSpendPaise,
    prevTotalPaise: prev.totalSpendPaise,
    paymentCount: Number(counts?.total ?? 0),
    taggedCount: Number(counts?.tagged ?? 0),
    topItems: cur.byItem.slice(0, 3),
    biggestDrop,
    owedUnsettledPaise: owed.totalPaise,
    owedCount: owed.rows.length,
    deliveryHandlingPaise: cur.deliveryHandlingPaise,
    topShop: cur.byShop[0] ?? null,
    topApp: cur.byApp[0] ?? null,
    receivedPaise: Number(receivedRow?.total ?? 0),
  };
}

// ---------------------------------------------------------------------------------------------
// Phase D: Shared receipt matching and item attachment (D1, D3, D4)
// ---------------------------------------------------------------------------------------------

export function findMatchingPaymentsForReceipt(
  db: Db,
  totalPaise: number,
  shopName: string | null,
  upiRef?: string | null,
  now = Date.now(),
  windowMs = 24 * 3_600_000,
): PaymentRow[] {
  const seen = new Map<number, { row: PaymentRow; score: number }>();
  const needle = shopName?.trim().toLowerCase() ?? "";

  if (upiRef) {
    const byRef = db
      .select(paymentColumns)
      .from(payment)
      .leftJoin(shop, eq(shop.id, payment.shopId))
      .where(eq(payment.upiRef, upiRef))
      .all();
    for (const r of attachLines(db, byRef)) {
      seen.set(r.id, { row: r, score: 100 });
    }
  }

  if (totalPaise > 0) {
    const windowRows = db
      .select(paymentColumns)
      .from(payment)
      .leftJoin(shop, eq(shop.id, payment.shopId))
      .where(
        and(
          eq(payment.direction, "debit"),
          eq(payment.kind, "spend"),
          eq(payment.amountPaise, totalPaise),
          gte(payment.occurredAt, now - windowMs),
          lte(payment.occurredAt, now + 300_000),
        ),
      )
      .orderBy(desc(payment.occurredAt))
      .limit(12)
      .all();

    for (const r of attachLines(db, windowRows)) {
      if (seen.has(r.id) || (upiRef && r.upiRef && r.upiRef !== upiRef)) continue;
      const shopMatch = needle && (r.shopName ?? "").toLowerCase().includes(needle) ? 10 : 0;
      const untaggedBonus = r.status === "untagged" ? 5 : 0;
      const recencyPenalty = Math.min(4, Math.abs(now - r.occurredAt) / 3_600_000 / 6);
      seen.set(r.id, { row: r, score: shopMatch + untaggedBonus - recencyPenalty });
    }
  }

  return [...seen.values()]
    .sort((a, b) => b.score - a.score || b.row.occurredAt - a.row.occurredAt)
    .slice(0, 5)
    .map((x) => x.row);
}

export function findPaymentByUpiRef(db: Db, upiRef: string): PaymentRow | null {
  const ref = upiRef.trim();
  if (!ref) return null;
  const row = db
    .select(paymentColumns)
    .from(payment)
    .leftJoin(shop, eq(shop.id, payment.shopId))
    .where(eq(payment.upiRef, ref))
    .orderBy(desc(payment.occurredAt))
    .get();
  return row ? attachLines(db, [row])[0] : null;
}

export function attachReceiptToPayment(
  db: Db,
  paymentId: number,
  lines: { name: string; qty: number; amountPaise: number }[],
  now = Date.now(),
  opts: { discountPaise?: number; upiRef?: string | null } = {},
) {
  if (!lines.length) throw new InputError("Add at least one receipt item to attach");
  const discountPaise = Math.max(0, Math.round(opts.discountPaise ?? 0));
  const cleanRef = opts.upiRef?.trim() ? opts.upiRef.trim() : null;
  const normalized: LineInput[] = lines.map((l) => ({
    itemName: l.name.trim(),
    qty: Math.max(1, Math.round(l.qty)),
    amountPaise: Math.round(l.amountPaise),
  }));
  for (const l of normalized) {
    if (!l.itemName) throw new InputError("Each item needs a name");
    if (!Number.isInteger(l.amountPaise) || l.amountPaise <= 0) {
      throw new InputError("Each item needs an amount above zero");
    }
  }
  db.transaction((tx) => {
    const p = tx.select().from(payment).where(eq(payment.id, paymentId)).get();
    if (!p) throw new InputError("That payment no longer exists");
    if (cleanRef && cleanRef !== p.upiRef) {
      if (p.upiRef) throw new InputError("This payment already has a different UPI Ref");
      assertUpiRefAvailable(tx, cleanRef, paymentId);
    }
    const sum = normalized.reduce((s, l) => s + l.amountPaise, 0);
    if (sum - discountPaise !== p.amountPaise) {
      throw new InputError(
        discountPaise > 0
          ? "Item amounts minus discount must add up to the payment total"
          : "Item amounts must add up to the payment total",
      );
    }
    tx.delete(itemLine).where(eq(itemLine.paymentId, paymentId)).run();
    writeLines(tx, paymentId, normalized);
    tx.update(payment)
      .set({
        discountPaise,
        autoRuleId: null,
        upiRef: sql`coalesce(${payment.upiRef}, ${cleanRef})`,
        status: "tagged",
        updatedAt: now,
      })
      .where(eq(payment.id, paymentId))
      .run();
    refreshSearch(tx, [paymentId]);
  });
}

export function getSmsGapSignals(db: Db): {
  manualCount: number;
  latestSmsAt: number | null;
  smsEnabledAt: number | null;
  dismissedAt: number | null;
} {
  const manualRow = db
    .select({ count: sql<number>`count(*)` })
    .from(payment)
    .where(eq(payment.source, "manual"))
    .get();
  const smsRow = db
    .select({ latest: sql<number | null>`max(coalesce(${payment.createdAt}, ${payment.occurredAt}))` })
    .from(payment)
    .where(eq(payment.source, "sms"))
    .get();
  const enabledRaw = Number(getSetting(db, "sms.enabledAt", "0"));
  const dismissedRaw = Number(getSetting(db, "home.smsGapDismissedAt", "0"));
  return {
    manualCount: Number(manualRow?.count ?? 0),
    latestSmsAt: smsRow?.latest ?? null,
    smsEnabledAt: Number.isFinite(enabledRaw) && enabledRaw > 0 ? enabledRaw : null,
    dismissedAt: Number.isFinite(dismissedRaw) && dismissedRaw > 0 ? dismissedRaw : null,
  };
}
