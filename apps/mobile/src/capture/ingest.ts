/**
 * Capture pipeline (PRD v2 §5, B2–B8): message → source_event → parse → account, shop, de-dup,
 * kind → payment. Runs on the phone in one transaction per batch; never logs message text.
 */
import { and, eq, gte, isNull, lte, ne, sql } from "drizzle-orm";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { account, itemLine, payment, sourceEvent } from "@/db/schema";
import type { Db } from "@/db/types";
import { getSetting, matchAutoRule, refreshSearch, setSetting, transferPairKey } from "@/db/repo";
import { resolveMerchantIdentity, upgradeTruncatedShopName } from "@/merchants/resolver";
import { recordAccountBalanceAndDetectGap } from "./balance-gap";
import { PARSER_VERSION, parseSms, type ParsedTxn, type SmsInput } from "./parse";
import { parseNotification, upiAppFromPackage, type NotificationInput } from "./parse/notification";

/** Same payment seen twice (SMS + manual entry, SMS + notification) when within this window (edge 1). */
export const MATCH_WINDOW_MS = 10 * 60_000;
const REFUND_LOOKBACK_MS = 60 * 86_400_000;
export const LAST_PROCESSED_KEY = "sms.lastProcessedAt";
export const LAST_PROCESSED_ID_KEY = "sms.lastProcessedId";

export type IngestStats = {
  seen: number;
  duplicates: number;
  created: number;
  merged: number;
  ignored: number;
  unrecognised: number;
};

/**
 * Banks, UPI apps and card issuers send from DLT headers ("AX-SBIUPI-S", "VM-HDFCBK", "SBIINB").
 * Messages from phone numbers are personal and are never read or stored.
 */
export const isTransactionalSender = (sender: string) => {
  const s = sender.trim();
  return (
    !/^\+?[\d\s-]{5,}$/.test(s) &&
    /^([A-Z]{2}-)?[A-Z0-9-]{3,14}(-[A-Z])?$/i.test(s) &&
    (s.match(/[A-Z]/gi)?.length ?? 0) >= 2
  );
};

const hashOf = (m: SmsInput) => bytesToHex(sha256(utf8ToBytes(`${m.sender}\u0000${m.receivedAt}\u0000${m.body}`)));

function upsertAccount(tx: Db, bank: string | null, last4: string | null) {
  if (!last4) return null;
  const b = bank ?? "Bank";
  const found = tx
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.bank, b), eq(account.last4, last4)))
    .get();
  return found?.id ?? tx.insert(account).values({ bank: b, last4 }).returning({ id: account.id }).get().id;
}

/** B8: resolves payee/UPI ID/narration into a canonical merchant identity via indexed lookup & normalization. */
function shopFor(tx: Db, payee: string | null, upiId: string | null, now: number) {
  return resolveMerchantIdentity(tx, { payee, upiId }, now)?.shopId ?? null;
}

/** B5: the payment this message describes, if it's already known (edges 1 and 2). */
function findExisting(tx: Db, r: ParsedTxn, type: "sms" | "notification") {
  if (r.upiRef) {
    const byRef = tx
      .select({ id: payment.id })
      .from(payment)
      .where(and(eq(payment.upiRef, r.upiRef), eq(payment.direction, r.direction)))
      .get();
    if (byRef) return byRef.id;
  }
  // Same amount and direction close in time, never against a payment that already has a message of
  // this type (two ₹20 SMS a minute apart are two payments), and never when refs differ.
  return tx
    .select({ id: payment.id })
    .from(payment)
    .where(
      and(
        eq(payment.amountPaise, r.amountPaise),
        eq(payment.direction, r.direction),
        gte(payment.occurredAt, r.occurredAt - MATCH_WINDOW_MS),
        lte(payment.occurredAt, r.occurredAt + MATCH_WINDOW_MS),
        r.upiRef ? isNull(payment.upiRef) : undefined,
        sql`not exists (select 1 from source_event e where e.payment_id = ${payment.id} and e.type = ${type})`,
      ),
    )
    .orderBy(sql`abs(${payment.occurredAt} - ${r.occurredAt})`)
    .get()?.id;
}

/** Edge 4: the debit a refund gives back, by ref, else same shop and amount within 60 days. */
function refundedPayment(tx: Db, r: ParsedTxn, shopId: number | null) {
  const where = [eq(payment.direction, "debit"), gte(payment.occurredAt, r.occurredAt - REFUND_LOOKBACK_MS)];
  if (r.upiRef) {
    const byRef = tx
      .select({ id: payment.id })
      .from(payment)
      .where(and(eq(payment.upiRef, r.upiRef), ...where))
      .get();
    if (byRef) return byRef.id;
  }
  if (!shopId) return null;
  return (
    tx
      .select({ id: payment.id })
      .from(payment)
      .where(and(eq(payment.shopId, shopId), eq(payment.amountPaise, r.amountPaise), ...where))
      .orderBy(sql`${payment.occurredAt} desc`)
      .get()?.id ?? null
  );
}

/** Edge 5: money out of one own account and into another, same amount, minutes apart. */
function transferPeer(tx: Db, r: ParsedTxn, accountId: number | null) {
  if (!accountId) return null;
  return tx
    .select({ id: payment.id, accountId: payment.accountId })
    .from(payment)
    .where(
      and(
        eq(payment.amountPaise, r.amountPaise),
        ne(payment.direction, r.direction),
        ne(payment.accountId, accountId),
        sql`${payment.accountId} is not null`,
        isNull(payment.transferPeerId),
        gte(payment.occurredAt, r.occurredAt - MATCH_WINDOW_MS),
        lte(payment.occurredAt, r.occurredAt + MATCH_WINDOW_MS),
      ),
    )
    .get();
}

function applyTxn(tx: Db, r: ParsedTxn, type: "sms" | "notification", now: number) {
  const accountId = upsertAccount(tx, r.bank, r.last4);
  const existing = findExisting(tx, r, type);
  if (existing) {
    const enrichShopId = shopFor(tx, r.payee, r.upiId, now);
    const current = tx
      .select({ shopId: payment.shopId, rawPayee: payment.rawPayee })
      .from(payment)
      .where(eq(payment.id, existing))
      .get();
    const incomingPayee = r.payee?.trim() ?? null;
    const storedPayee = current?.rawPayee?.trim() ?? null;
    const preferIncomingPayee = Boolean(
      incomingPayee &&
        (!storedPayee ||
          (incomingPayee.length > storedPayee.length &&
            incomingPayee.toLowerCase().startsWith(storedPayee.toLowerCase()))),
    );
    const targetShopId = current?.shopId ?? enrichShopId;
    if (incomingPayee && targetShopId) {
      upgradeTruncatedShopName(tx, targetShopId, incomingPayee, now);
    }
    tx.update(payment)
      .set({
        upiRef: sql`coalesce(${payment.upiRef}, ${r.upiRef})`,
        upiApp: sql`coalesce(${payment.upiApp}, ${r.upiApp ?? null})`,
        accountId: sql`coalesce(${payment.accountId}, ${accountId})`,
        shopId: sql`coalesce(${payment.shopId}, ${enrichShopId})`,
        rawPayee: preferIncomingPayee ? incomingPayee : sql`coalesce(${payment.rawPayee}, ${r.payee})`,
        rawUpiId: sql`coalesce(${payment.rawUpiId}, ${r.upiId})`,
        updatedAt: now,
      })
      .where(eq(payment.id, existing))
      .run();
    refreshSearch(tx, [existing]);
    return { paymentId: existing, merged: true, accountId };
  }

  const shopId = shopFor(tx, r.payee, r.upiId, now);
  let kind: "spend" | "self_transfer" | "refund" = "spend";
  let linkedPaymentId: number | null = null;
  if (r.hint === "card_bill") kind = "self_transfer"; // paying a card bill moves money, it isn't spend (edge 6)
  if (r.hint === "refund") {
    kind = "refund";
    linkedPaymentId = refundedPayment(tx, r, shopId);
  }

  const id = tx
    .insert(payment)
    .values({
      amountPaise: r.amountPaise,
      direction: r.direction,
      occurredAt: r.occurredAt,
      shopId,
      upiApp: r.upiApp ?? null,
      accountId,
      upiRef: r.upiRef,
      rawPayee: r.payee,
      rawUpiId: r.upiId,
      status: "untagged",
      kind,
      source: type,
      linkedPaymentId,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: payment.id })
    .get().id;

  if (kind === "spend") {
    const rule = r.direction === "debit" ? matchAutoRule(tx, shopId, r.amountPaise) : null;
    if (rule) {
      tx.insert(itemLine).values({ paymentId: id, itemId: rule.itemId, qty: 1, amountPaise: r.amountPaise }).run();
      tx.update(payment).set({ status: "tagged", autoRuleId: rule.id }).where(eq(payment.id, id)).run();
    }
    const peer = transferPeer(tx, r, accountId);
    const answer = peer ? getSetting(tx, transferPairKey(accountId, peer.accountId), "") : "";
    if (peer && answer !== "no") {
      const set = answer === "yes" ? { kind: "self_transfer" as const } : {};
      tx.update(payment)
        .set({ transferPeerId: peer.id, ...set })
        .where(eq(payment.id, id))
        .run();
      tx.update(payment)
        .set({ transferPeerId: id, ...set })
        .where(eq(payment.id, peer.id))
        .run();
    }
  }
  refreshSearch(tx, [id]);
  return { paymentId: id, merged: false, accountId };
}

/** Ingest a batch of messages (live or back-fill). Re-sending the same message is harmless. */
export function ingestMessages(
  db: Db,
  messages: SmsInput[],
  opts: { type?: "sms" | "notification"; now?: number; onCreated?: (paymentId: number) => void } = {},
): IngestStats {
  const type = opts.type ?? "sms";
  const now = opts.now ?? Date.now();
  const stats: IngestStats = { seen: 0, duplicates: 0, created: 0, merged: 0, ignored: 0, unrecognised: 0 };
  db.transaction((tx) => {
    let latest = Number(getSetting(tx, LAST_PROCESSED_KEY, "0"));
    let latestId = Number(getSetting(tx, LAST_PROCESSED_ID_KEY, "-1"));
    for (const m of messages) {
      stats.seen++;
      if (m.receivedAt > latest) {
        latest = m.receivedAt;
        latestId = m.id ?? -1;
      } else if (m.receivedAt === latest && (m.id ?? -1) > latestId) {
        latestId = m.id!;
      }
      if (type === "sms" && !isTransactionalSender(m.sender)) {
        stats.ignored++;
        continue;
      }
      const inserted = tx
        .insert(sourceEvent)
        .values({
          type,
          sender: m.sender,
          receivedAt: m.receivedAt,
          rawText: m.body,
          parserVersion: PARSER_VERSION,
          status: "ignored",
          dedupeHash: hashOf(m),
        })
        .onConflictDoNothing()
        .returning({ id: sourceEvent.id })
        .get();
      if (!inserted) {
        stats.duplicates++;
        continue;
      }
      const r = parseSms(m);
      if (r.type === "txn") {
        const { paymentId, merged, accountId } = applyTxn(tx, r, type, now);
        tx.update(sourceEvent).set({ status: "txn", paymentId }).where(eq(sourceEvent.id, inserted.id)).run();
        if (type === "sms" && r.balancePaise !== null && r.last4) {
          recordAccountBalanceAndDetectGap(tx, {
            accountId,
            bank: r.bank,
            last4: r.last4,
            newBalancePaise: r.balancePaise,
            occurredAt: r.occurredAt,
          });
        }
        if (merged) stats.merged++;
        else {
          stats.created++;
          opts.onCreated?.(paymentId);
        }
      } else if (r.type === "unrecognised") {
        tx.update(sourceEvent).set({ status: "unrecognised" }).where(eq(sourceEvent.id, inserted.id)).run();
        stats.unrecognised++;
      } else {
        // Only the reason is kept for ignored messages; their text isn't needed for anything.
        tx.update(sourceEvent).set({ reason: r.reason, rawText: null }).where(eq(sourceEvent.id, inserted.id)).run();
        stats.ignored++;
      }
    }
    if (type === "sms") {
      setSetting(tx, LAST_PROCESSED_KEY, String(latest));
      if (latestId >= 0) setSetting(tx, LAST_PROCESSED_ID_KEY, String(latestId));
    }
  });
  return stats;
}

/** Ingest UPI app notifications (PRD B4), merging `upiApp` into matching SMS payments or creating new ones. */
export function ingestNotifications(
  db: Db,
  notifications: NotificationInput[],
  opts: { now?: number; onCreated?: (paymentId: number) => void } = {},
): IngestStats {
  const now = opts.now ?? Date.now();
  const stats: IngestStats = { seen: 0, duplicates: 0, created: 0, merged: 0, ignored: 0, unrecognised: 0 };
  db.transaction((tx) => {
    for (const n of notifications) {
      stats.seen++;
      if (!upiAppFromPackage(n.packageName)) {
        stats.ignored++;
        continue;
      }
      const rawText = JSON.stringify({ title: n.title, text: n.text });
      const dedupeHash = bytesToHex(
        sha256(utf8ToBytes(`notif\u0000${n.packageName}\u0000${n.receivedAt}\u0000${n.title}\u0000${n.text}`)),
      );
      const inserted = tx
        .insert(sourceEvent)
        .values({
          type: "notification",
          sender: n.packageName,
          receivedAt: n.receivedAt,
          rawText,
          parserVersion: PARSER_VERSION,
          status: "ignored",
          dedupeHash,
        })
        .onConflictDoNothing()
        .returning({ id: sourceEvent.id })
        .get();
      if (!inserted) {
        stats.duplicates++;
        continue;
      }
      const r = parseNotification(n);
      if (r.type === "txn") {
        const { paymentId, merged } = applyTxn(tx, r, "notification", now);
        tx.update(sourceEvent).set({ status: "txn", paymentId }).where(eq(sourceEvent.id, inserted.id)).run();
        if (merged) stats.merged++;
        else {
          stats.created++;
          opts.onCreated?.(paymentId);
        }
      } else if (r.type === "unrecognised") {
        tx.update(sourceEvent).set({ status: "unrecognised" }).where(eq(sourceEvent.id, inserted.id)).run();
        stats.unrecognised++;
      } else {
        tx.update(sourceEvent).set({ reason: r.reason, rawText: null }).where(eq(sourceEvent.id, inserted.id)).run();
        stats.ignored++;
      }
    }
  });
  return stats;
}

/** After a parser update, read stored unrecognised messages again (edge 8). */
export function reparseStored(db: Db, now = Date.now()) {
  let recovered = 0;
  db.transaction((tx) => {
    const rows = tx
      .select()
      .from(sourceEvent)
      .where(
        and(
          eq(sourceEvent.status, "unrecognised"),
          sql`${sourceEvent.rawText} is not null`,
          sql`${sourceEvent.parserVersion} < ${PARSER_VERSION}`,
        ),
      )
      .all();
    for (const e of rows) {
      let r: ReturnType<typeof parseSms>;
      if (e.type === "notification") {
        let title = "";
        let text = e.rawText!;
        try {
          const parsed = JSON.parse(e.rawText!) as { title?: string; text?: string };
          title = parsed.title ?? "";
          text = parsed.text ?? e.rawText!;
        } catch {
          // fallback raw text
        }
        r = parseNotification({ packageName: e.sender ?? "", title, text, receivedAt: e.receivedAt });
      } else {
        r = parseSms({ sender: e.sender ?? "", body: e.rawText!, receivedAt: e.receivedAt });
      }
      if (r.type === "txn") {
        const { paymentId } = applyTxn(tx, r, e.type === "notification" ? "notification" : "sms", now);
        tx.update(sourceEvent)
          .set({ status: "txn", paymentId, parserVersion: PARSER_VERSION })
          .where(eq(sourceEvent.id, e.id))
          .run();
        recovered++;
      } else {
        tx.update(sourceEvent)
          .set({ status: r.type === "unrecognised" ? "unrecognised" : "ignored", parserVersion: PARSER_VERSION })
          .where(eq(sourceEvent.id, e.id))
          .run();
      }
    }
  });
  return recovered;
}
