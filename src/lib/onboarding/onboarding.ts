import { z } from "zod";
import type { UpiAppValue } from "@/lib/supabase/types";

export const UPI_APPS: { value: UpiAppValue; label: string }[] = [
  { value: "gpay", label: "GPay" },
  { value: "phonepe", label: "PhonePe" },
  { value: "navi", label: "Navi" },
  { value: "bhim", label: "BHIM" },
  { value: "paytm", label: "Paytm" },
  { value: "other", label: "Other" },
];

/** Starter items (PRD ON-3), each mapped to one of the default categories seeded per user. */
export const STARTER_ITEMS: { name: string; category: string }[] = [
  { name: "Milk", category: "Groceries" },
  { name: "Groceries", category: "Groceries" },
  { name: "Vegetables", category: "Groceries" },
  { name: "Fruits", category: "Groceries" },
  { name: "Bread & eggs", category: "Groceries" },
  { name: "Water", category: "Groceries" },
  { name: "Chai", category: "Food & drinks" },
  { name: "Coffee", category: "Food & drinks" },
  { name: "Snacks", category: "Food & drinks" },
  { name: "Lunch", category: "Food & drinks" },
  { name: "Eating out", category: "Food & drinks" },
  { name: "Food delivery", category: "Food & drinks" },
  { name: "Cigarettes", category: "Habits" },
  { name: "Metro", category: "Transport" },
  { name: "Auto / cab", category: "Transport" },
  { name: "Bus", category: "Transport" },
  { name: "Fuel", category: "Transport" },
  { name: "Mobile recharge", category: "Bills & recharge" },
  { name: "Electricity", category: "Bills & recharge" },
  { name: "Internet", category: "Bills & recharge" },
  { name: "Medicines", category: "Health" },
  { name: "Gym", category: "Health" },
  { name: "Laundry", category: "Housing" },
  { name: "Movies", category: "Entertainment" },
];

const CUSTOM_CATEGORY = "Other";
const MAX_NAME = 60;
const MAX_ITEMS = 60;

const cleanName = (s: string) => s.trim().replace(/\s+/g, " ");

export const onboardingSchema = z.object({
  upiApps: z
    .array(z.enum(UPI_APPS.map((a) => a.value) as [UpiAppValue, ...UpiAppValue[]]))
    .transform((apps) => [...new Set(apps)])
    .refine((apps) => apps.length > 0, "Pick at least one UPI app"),
  items: z
    .array(z.string())
    .transform((names) => {
      const seen = new Set<string>();
      return names.map(cleanName).filter((n) => {
        const key = n.toLowerCase();
        if (!n || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    })
    .pipe(
      z
        .array(z.string().max(MAX_NAME, `Keep item names under ${MAX_NAME} characters`))
        .min(1, "Pick at least one item")
        .max(MAX_ITEMS, `Pick up to ${MAX_ITEMS} items`),
    ),
});

export type OnboardingInput = { upiApps: UpiAppValue[]; items: string[] };
export type ExistingItem = { id: string; name: string; is_usual: boolean };

/**
 * Works out the writes for onboarding without touching the database, so it can be tested
 * and re-run safely: existing items (matched case-insensitively) are marked usual, not duplicated.
 */
export function planOnboarding({
  userId,
  categories,
  existing,
  input,
}: {
  userId: string;
  categories: { id: string; name: string }[];
  existing: ExistingItem[];
  input: OnboardingInput;
}) {
  const categoryId = (name: string) => categories.find((c) => c.name === name)?.id ?? null;
  const starterCategory = new Map(STARTER_ITEMS.map((i) => [i.name.toLowerCase(), i.category]));
  const existingByName = new Map(existing.map((i) => [i.name.toLowerCase(), i]));

  const insert: { user_id: string; name: string; category_id: string | null; is_usual: true }[] =
    [];
  const markUsual: string[] = [];

  for (const name of input.items) {
    const found = existingByName.get(name.toLowerCase());
    if (found) {
      if (!found.is_usual) markUsual.push(found.id);
      continue;
    }
    insert.push({
      user_id: userId,
      name,
      category_id: categoryId(starterCategory.get(name.toLowerCase()) ?? CUSTOM_CATEGORY),
      is_usual: true,
    });
  }

  // Usual items the user deselected: drop the flag only, so history is untouched.
  const chosen = new Set(input.items.map((n) => n.toLowerCase()));
  const unmarkUsual = existing
    .filter((i) => i.is_usual && !chosen.has(i.name.toLowerCase()))
    .map((i) => i.id);

  return { insert, markUsual, unmarkUsual, profile: { upi_apps: input.upiApps } };
}
