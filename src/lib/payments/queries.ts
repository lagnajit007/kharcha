import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Payment } from "./types";
import type { SpendRow } from "./summary";

/** Most recent payments loaded for lists and the Inbox (PRD §7: find and fix any payment). */
export const PAYMENT_LIMIT = 1000;

/** Recent payments with shop and item lines. RLS limits it to the signed-in user. Cached per request. */
export const getPayments = cache(async (): Promise<Payment[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select(
      `id, amount_paise, direction, occurred_at, upi_app, source, status, is_transfer, is_sample, note,
       shop:shops(id, display_name),
       item_lines(id, amount_paise, quantity, item:items(id, name, category_id))`,
    )
    .order("occurred_at", { ascending: false })
    .limit(PAYMENT_LIMIT);
  if (error) throw new Error("Couldn't load payments");

  return (data ?? []).map((t) => ({
    id: t.id,
    amountPaise: Number(t.amount_paise),
    direction: t.direction,
    occurredAt: t.occurred_at,
    upiApp: t.upi_app,
    source: t.source,
    status: t.status,
    isTransfer: t.is_transfer,
    isSample: t.is_sample,
    note: t.note,
    shop: t.shop ? { id: t.shop.id, name: t.shop.display_name } : null,
    lines: (t.item_lines ?? [])
      .map((l) => ({
        id: l.id,
        itemId: l.item?.id ?? null,
        itemName: l.item?.name ?? null,
        categoryId: l.item?.category_id ?? null,
        amountPaise: Number(l.amount_paise),
        quantity: Number(l.quantity),
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise),
  }));
});

/** Spend (no transfers, no credits) between two instants, one row per item line. */
export async function getSpendRows(from: Date, to: Date): Promise<SpendRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("spend_lines")
    .select(
      "transaction_id, occurred_at, shop_id, upi_app, item_id, category_id, quantity, amount_paise",
    )
    .gte("occurred_at", from.toISOString())
    .lt("occurred_at", to.toISOString())
    .limit(5000);
  if (error) throw new Error("Couldn't load spending");
  return (data ?? []).map((r) => ({
    transactionId: r.transaction_id!,
    occurredAt: r.occurred_at!,
    shopId: r.shop_id,
    upiApp: r.upi_app,
    itemId: r.item_id,
    categoryId: r.category_id,
    quantity: Number(r.quantity ?? 1),
    amountPaise: Number(r.amount_paise ?? 0),
  }));
}

/** Display names for items, categories and shops, plus lists for the filter pickers. */
export const getNames = cache(async () => {
  const supabase = await createClient();
  const [items, categories, shops] = await Promise.all([
    supabase.from("items").select("id, name").order("name"),
    supabase.from("categories").select("id, name").order("name"),
    supabase.from("shops").select("id, display_name").order("display_name"),
  ]);
  const toMap = (rows: { id: string; name: string }[]) =>
    Object.fromEntries(rows.map((r) => [r.id, r.name]));
  const shopRows = (shops.data ?? []).map((s) => ({ id: s.id, name: s.display_name }));
  return {
    items: toMap(items.data ?? []),
    categories: toMap(categories.data ?? []),
    shops: toMap(shopRows),
    lists: {
      items: items.data ?? [],
      categories: categories.data ?? [],
      shops: shopRows,
    },
  };
});

export type Names = Awaited<ReturnType<typeof getNames>>;

export const hasSampleData = cache(async () => {
  const supabase = await createClient();
  const { count } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .eq("is_sample", true);
  return (count ?? 0) > 0;
});
