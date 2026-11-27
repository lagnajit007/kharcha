import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { UpiAppValue } from "@/lib/supabase/types";
import type { ItemOption, MemoryRow } from "./suggest";

export type ShopOption = { id: string; name: string; aliases: string[] };

export type QuickAddContext = {
  profileApps: UpiAppValue[];
  items: ItemOption[];
  /** Most recently used first. */
  shops: ShopOption[];
  memory: MemoryRow[];
  lastUsedApp: UpiAppValue | null;
};

/** Everything quick add needs to pre-fill the form. RLS limits every query to the signed-in user. */
export async function getQuickAddContext(userId: string): Promise<QuickAddContext> {
  const supabase = await createClient();
  const [profile, items, shops, memory, recent] = await Promise.all([
    supabase.from("profiles").select("upi_apps").eq("id", userId).maybeSingle(),
    supabase
      .from("items")
      .select("id, name, is_usual")
      .is("archived_at", null)
      .is("merged_into_id", null),
    supabase.from("shops").select("id, display_name, aliases, created_at"),
    supabase.from("shop_memory").select("shop_id, item_id, times_seen, last_upi_app, updated_at"),
    supabase
      .from("transactions")
      .select("shop_id, upi_app, occurred_at")
      .order("occurred_at", { ascending: false })
      .limit(100),
  ]);

  // Order shops by when they were last paid, then by creation.
  const lastPaid = new Map<string, string>();
  for (const t of recent.data ?? []) {
    if (t.shop_id && !lastPaid.has(t.shop_id)) lastPaid.set(t.shop_id, t.occurred_at);
  }
  const shopList = (shops.data ?? [])
    .map((s) => ({
      id: s.id,
      name: s.display_name,
      aliases: s.aliases,
      sortKey: lastPaid.get(s.id) ?? s.created_at,
    }))
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .map(({ id, name, aliases }) => ({ id, name, aliases }));

  return {
    profileApps: profile.data?.upi_apps ?? [],
    items: items.data ?? [],
    shops: shopList,
    memory: memory.data ?? [],
    lastUsedApp: recent.data?.find((t) => t.upi_app)?.upi_app ?? null,
  };
}
