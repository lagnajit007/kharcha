import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * Local data model (PRD v2 §8). Money is always integer paise. Times are Unix milliseconds.
 * Phase A creates the tables it uses; account, source_event, auto_rule and goal come with their phases.
 */

export const category = sqliteTable(
  "category",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    icon: text("icon"),
    colour: text("colour"),
  },
  (t) => [uniqueIndex("category_name_key").on(sql`lower(${t.name})`)],
);

export const item = sqliteTable(
  "item",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    categoryId: integer("category_id").references(() => category.id, { onDelete: "set null" }),
    unit: text("unit"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("item_name_key").on(sql`lower(${t.name})`)],
);

export const shop = sqliteTable(
  "shop",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    displayName: text("display_name").notNull(),
    /** JSON arrays: messy payee names and UPI IDs that mean this shop (PRD B8). */
    aliases: text("aliases", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    upiIds: text("upi_ids", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    defaultCategoryId: integer("default_category_id").references(() => category.id, {
      onDelete: "set null",
    }),
  },
  (t) => [uniqueIndex("shop_name_key").on(sql`lower(${t.displayName})`)],
);

export const DIRECTIONS = ["debit", "credit"] as const;
export const STATUSES = ["untagged", "tagged", "ignored"] as const;
export const KINDS = ["spend", "self_transfer", "refund", "paid_for_other"] as const;
export const SOURCES = ["manual", "sms", "notification"] as const;

/** Bank accounts and cards seen in SMS (PRD B3, B7): used to show where money moved and to spot self-transfers. */
export const account = sqliteTable(
  "account",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    bank: text("bank").notNull(),
    last4: text("last4").notNull(),
    label: text("label"),
  },
  (t) => [uniqueIndex("account_bank_last4_key").on(t.bank, t.last4)],
);

export const payment = sqliteTable(
  "payment",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    amountPaise: integer("amount_paise").notNull(),
    direction: text("direction", { enum: DIRECTIONS }).notNull().default("debit"),
    occurredAt: integer("occurred_at").notNull(),
    shopId: integer("shop_id").references(() => shop.id, { onDelete: "set null" }),
    upiApp: text("upi_app"),
    accountId: integer("account_id"),
    upiRef: text("upi_ref"),
    status: text("status", { enum: STATUSES }).notNull().default("untagged"),
    kind: text("kind", { enum: KINDS }).notNull().default("spend"),
    paidForName: text("paid_for_name"),
    settledAt: integer("settled_at"),
    note: text("note"),
    source: text("source", { enum: SOURCES }).notNull().default("manual"),
    /** A refund points at the payment it refunds (edge 4). */
    linkedPaymentId: integer("linked_payment_id"),
    /** The other half of a possible move between own accounts, until the person confirms (B7). */
    transferPeerId: integer("transfer_peer_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [
    check("payment_amount_positive", sql`${t.amountPaise} > 0`),
    index("payment_occurred_at_idx").on(t.occurredAt),
    index("payment_shop_idx").on(t.shopId),
    index("payment_upi_ref_idx").on(t.upiRef),
  ],
);

export const SOURCE_TYPES = ["sms", "notification", "manual", "share"] as const;
export const SOURCE_STATUSES = ["txn", "ignored", "unrecognised"] as const;

/**
 * Every captured message (PRD §8). The raw text stays inside the encrypted database so it can be
 * re-parsed when the parser improves (edge 8); the person can purge it.
 */
export const sourceEvent = sqliteTable(
  "source_event",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type", { enum: SOURCE_TYPES }).notNull(),
    sender: text("sender"),
    receivedAt: integer("received_at").notNull(),
    rawText: text("raw_text"),
    parserVersion: integer("parser_version").notNull(),
    status: text("status", { enum: SOURCE_STATUSES }).notNull(),
    /** Why it was ignored (failed, otp, promo…); kept for audit. */
    reason: text("reason"),
    dedupeHash: text("dedupe_hash").notNull(),
    paymentId: integer("payment_id").references(() => payment.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("source_event_dedupe_key").on(t.dedupeHash),
    index("source_event_status_idx").on(t.status, t.receivedAt),
    index("source_event_payment_idx").on(t.paymentId),
  ],
);

export const itemLine = sqliteTable(
  "item_line",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    paymentId: integer("payment_id")
      .notNull()
      .references(() => payment.id, { onDelete: "cascade" }),
    itemId: integer("item_id").references(() => item.id, { onDelete: "set null" }),
    qty: real("qty").notNull().default(1),
    amountPaise: integer("amount_paise").notNull(),
  },
  (t) => [
    check("item_line_amount_positive", sql`${t.amountPaise} > 0`),
    check("item_line_qty_positive", sql`${t.qty} > 0`),
    index("item_line_item_idx").on(t.itemId),
    index("item_line_payment_idx").on(t.paymentId),
  ],
);

/** How often an item was chosen at a shop, per amount bucket (PRD C2: ₹20 at the tea stall = chai). */
export const shopItemStat = sqliteTable(
  "shop_item_stat",
  {
    shopId: integer("shop_id")
      .notNull()
      .references(() => shop.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    amountBucket: integer("amount_bucket").notNull(),
    timesChosen: integer("times_chosen").notNull().default(0),
    lastChosenAt: integer("last_chosen_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.itemId, t.amountBucket] })],
);

export const setting = sqliteTable("setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Payment = typeof payment.$inferSelect;
export type ItemLine = typeof itemLine.$inferSelect;
export type Item = typeof item.$inferSelect;
export type Category = typeof category.$inferSelect;
export type Shop = typeof shop.$inferSelect;
