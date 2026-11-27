import type { UpiAppValue } from "@/lib/supabase/types";

export type MemoryRow = {
  shop_id: string;
  item_id: string;
  times_seen: number;
  last_upi_app: UpiAppValue | null;
  updated_at: string;
};

export type ItemOption = { id: string; name: string; is_usual: boolean };

/** PRD CA-2: after 3 entries at a shop, its top item is pre-selected. */
export const PRESELECT_AFTER = 3;

/**
 * What quick add should show for a shop: chip order, pre-selected items and the UPI app.
 * Order: this shop's items by how often they were bought, then usual items, then the rest (A–Z).
 */
export function suggestForShop({
  shopId,
  memory,
  items,
  lastUsedApp,
  profileApps,
}: {
  shopId: string | null;
  memory: MemoryRow[];
  items: ItemOption[];
  lastUsedApp: UpiAppValue | null;
  profileApps: readonly UpiAppValue[];
}) {
  const forShop = shopId
    ? memory
        .filter((m) => m.shop_id === shopId)
        .sort((a, b) => b.times_seen - a.times_seen || b.updated_at.localeCompare(a.updated_at))
    : [];
  const known = new Set(items.map((i) => i.id));
  const shopOrder = forShop.map((m) => m.item_id).filter((id) => known.has(id));
  const byName = (a: ItemOption, b: ItemOption) => a.name.localeCompare(b.name);
  const usual = items.filter((i) => i.is_usual && !shopOrder.includes(i.id)).sort(byName);
  const rest = items.filter((i) => !i.is_usual && !shopOrder.includes(i.id)).sort(byName);

  const top = forShop.find((m) => known.has(m.item_id));
  const selectedItemIds = top && top.times_seen >= PRESELECT_AFTER ? [top.item_id] : [];

  const lastAtShop = [...forShop].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
    ?.last_upi_app;
  // Only suggest apps the user still has, so the segmented control always shows the choice.
  const allowed = (app: UpiAppValue | null | undefined): app is UpiAppValue =>
    Boolean(app) && (profileApps.length === 0 || profileApps.includes(app!));
  const upiApp = [lastAtShop, lastUsedApp].find(allowed) ?? profileApps[0] ?? "other";

  return {
    itemOrder: [...shopOrder, ...usual.map((i) => i.id), ...rest.map((i) => i.id)],
    selectedItemIds,
    upiApp,
  };
}
