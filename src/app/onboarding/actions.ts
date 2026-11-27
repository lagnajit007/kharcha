"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { onboardingSchema, planOnboarding } from "@/lib/onboarding/onboarding";
import { SIGN_IN_PATH } from "@/lib/auth/paths";

export type OnboardingResult = { error: string } | undefined;

/** Saves the chosen UPI apps and usual items, marks onboarding done, then goes Home. */
export async function completeOnboarding(raw: unknown): Promise<OnboardingResult> {
  const parsed = onboardingSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your choices" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(SIGN_IN_PATH);

  const [{ data: categories, error: catError }, { data: existing, error: itemError }] =
    await Promise.all([
      supabase.from("categories").select("id, name"),
      supabase.from("items").select("id, name, is_usual"),
    ]);
  if (catError || itemError) return { error: "Couldn't load your account. Please try again." };

  const plan = planOnboarding({
    userId: user.id,
    categories: categories ?? [],
    existing: existing ?? [],
    input: parsed.data,
  });

  if (plan.insert.length) {
    const { error } = await supabase.from("items").insert(plan.insert);
    if (error) return { error: "Couldn't save your items. Please try again." };
  }
  if (plan.markUsual.length) {
    const { error } = await supabase
      .from("items")
      .update({ is_usual: true })
      .in("id", plan.markUsual);
    if (error) return { error: "Couldn't save your items. Please try again." };
  }
  if (plan.unmarkUsual.length) {
    const { error } = await supabase
      .from("items")
      .update({ is_usual: false })
      .in("id", plan.unmarkUsual);
    if (error) return { error: "Couldn't save your items. Please try again." };
  }
  // .select() so a missing profile row (0 rows updated, no error) is caught instead of
  // looping between onboarding and Home.
  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ ...plan.profile, onboarded_at: new Date().toISOString() })
    .eq("id", user.id)
    .select("id");
  if (error || !updated?.length) {
    return { error: "Couldn't finish setup: your account profile is missing. Please try again." };
  }

  redirect("/");
}
