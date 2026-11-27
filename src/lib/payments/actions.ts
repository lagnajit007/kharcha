"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { quickAddSchema } from "@/lib/quick-add/schema";

export type ActionResult = { ok: true; id?: string; count?: number } | { ok: false; error: string };

/** Database functions raise messages written for people with errcode 22023; anything else is generic. */
function friendly(error: { code?: string; message: string } | null, fallback: string) {
  if (error?.code === "22023") return error.message;
  if (error?.code === "P0002") return "That payment no longer exists.";
  return fallback;
}

const toLines = (lines: z.output<typeof quickAddSchema>["lines"]) =>
  lines.map((l) =>
    l.itemId
      ? { item_id: l.itemId, amount_paise: l.amountPaise }
      : { item_name: l.itemName, amount_paise: l.amountPaise },
  );

/** Every page that shows payments or totals. */
function refreshAll() {
  for (const p of ["/", "/transactions", "/inbox", "/insights", "/add"]) revalidatePath(p);
}

/** Quick add: payment + items + shop memory in one database call (PRD CA-1 to CA-3). */
export async function saveQuickAdd(raw: unknown): Promise<ActionResult> {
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
    p_lines: toLines(v.lines),
  });
  if (error || !data)
    return { ok: false, error: friendly(error, "Couldn't save. Please try again.") };
  refreshAll();
  return { ok: true, id: data };
}

const editSchema = z.object({
  id: z.string().uuid(),
  occurredAt: z.string().datetime({ offset: true }),
  payment: quickAddSchema,
});

export async function updatePayment(raw: unknown): Promise<ActionResult> {
  const parsed = editSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the payment details" };
  }
  const { id, occurredAt, payment: v } = parsed.data;
  if (Date.parse(occurredAt) > Date.now() + 5 * 60_000) {
    return { ok: false, error: "The payment time can't be in the future" };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_payment", {
    p_id: id,
    p_amount_paise: v.amountPaise,
    p_shop_name: v.shop,
    p_upi_app: v.upiApp,
    p_occurred_at: occurredAt,
    p_note: v.note ?? "",
    p_lines: toLines(v.lines),
  });
  if (error)
    return { ok: false, error: friendly(error, "Couldn't save the changes. Please try again.") };
  refreshAll();
  return { ok: true, id };
}

const idSchema = z.string().uuid();

export async function deletePayment(id: unknown): Promise<ActionResult> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "That payment no longer exists." };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("transactions")
    .delete({ count: "exact" })
    .eq("id", parsed.data);
  if (error || !count) return { ok: false, error: "Couldn't delete. Please try again." };
  refreshAll();
  return { ok: true };
}

/** Transfers to friends or your own accounts are left out of every spend total (PRD CA-6). */
export async function setTransfer(id: unknown, isTransfer: unknown): Promise<ActionResult> {
  const parsed = z.tuple([idSchema, z.boolean()]).safeParse([id, isTransfer]);
  if (!parsed.success) return { ok: false, error: "That payment no longer exists." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_transfer", {
    p_id: parsed.data[0],
    p_is_transfer: parsed.data[1],
  });
  if (error) return { ok: false, error: friendly(error, "Couldn't update. Please try again.") };
  refreshAll();
  return { ok: true };
}

/** Demo only: a realistic month of sample payments, all marked so they can be removed exactly. */
export async function loadSampleData(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("load_sample_data");
  if (error)
    return { ok: false, error: friendly(error, "Couldn't load sample data. Please try again.") };
  refreshAll();
  return { ok: true, count: data ?? 0 };
}

export async function removeSampleData(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remove_sample_data");
  if (error) return { ok: false, error: "Couldn't remove sample data. Please try again." };
  refreshAll();
  return { ok: true, count: data ?? 0 };
}
