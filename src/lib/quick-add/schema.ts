import { z } from "zod";
import { UPI_APPS } from "@/lib/onboarding/onboarding";
import type { UpiAppValue } from "@/lib/supabase/types";

/** ₹10,00,000 — anything bigger is almost certainly a typo for a UPI payment. */
export const MAX_AMOUNT_PAISE = 10_00_000_00;

const paise = z.number().int().positive().max(MAX_AMOUNT_PAISE, "That amount looks too large");

const line = z
  .object({
    itemId: z.string().uuid().or(z.string().min(1)).optional(),
    itemName: z.string().trim().max(60).optional(),
    amountPaise: paise,
  })
  .refine((l) => Boolean(l.itemId) || Boolean(l.itemName), "Each item needs a name");

export const quickAddSchema = z
  .object({
    amountPaise: paise,
    shop: z
      .string()
      .transform((s) => s.trim().replace(/\s+/g, " "))
      .pipe(z.string().min(1, "Add the shop or person you paid").max(120)),
    upiApp: z.enum(UPI_APPS.map((a) => a.value) as [UpiAppValue, ...UpiAppValue[]]),
    note: z
      .string()
      .max(500)
      .optional()
      .nullable()
      .transform((n) => (n?.trim() ? n.trim() : null)),
    lines: z.array(line).max(30),
  })
  .refine(
    (v) => v.lines.length === 0 || v.lines.reduce((s, l) => s + l.amountPaise, 0) === v.amountPaise,
    { message: "Item amounts must add up to the payment total", path: ["lines"] },
  );

export type QuickAddInput = z.input<typeof quickAddSchema>;
