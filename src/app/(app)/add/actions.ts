"use server";

import { createClient } from "@/lib/supabase/server";
import { quickAddSchema } from "@/lib/quick-add/schema";

export type SaveQuickAddResult = { ok: true; id: string } | { ok: false; error: string };

/** Validates the quick-add form, then saves payment + items + shop memory in one database call. */
export async function saveQuickAdd(raw: unknown): Promise<SaveQuickAddResult> {
  const parsed = quickAddSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the payment details" };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_manual_payment", {
    p_amount_paise: v.amountPaise,
    p_shop_name: v.shop,
    p_upi_app: v.upiApp,
    p_note: v.note ?? "",
    p_lines: v.lines.map((l) =>
      l.itemId
        ? { item_id: l.itemId, amount_paise: l.amountPaise }
        : { item_name: l.itemName, amount_paise: l.amountPaise },
    ),
  });

  if (error || !data) {
    // Messages raised by the database function are written for people; anything else is generic.
    const friendly = error?.code === "22023" ? error.message : "Couldn't save. Please try again.";
    return { ok: false, error: friendly };
  }
  return { ok: true, id: data };
}
