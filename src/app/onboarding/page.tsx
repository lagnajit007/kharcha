import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile, getUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/paths";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Set up · Kharcha" };

/** Reads the session, so it streams in behind Suspense. Onboarded users go straight Home. */
async function Onboarding() {
  const user = await getUser();
  if (!user) redirect(SIGN_IN_PATH);
  const profile = await getProfile(user.id);
  if (profile?.onboarded_at) redirect("/");

  const supabase = await createClient();
  const { data: usual } = await supabase.from("items").select("name").eq("is_usual", true);

  return (
    <OnboardingForm
      initialApps={profile?.upi_apps ?? []}
      initialItems={(usual ?? []).map((i) => i.name)}
    />
  );
}

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-6 px-5 pt-[calc(env(safe-area-inset-top)+24px)] pb-6">
      <p className="font-heading text-[length:var(--text-xl)] font-semibold tracking-[var(--tracking-display)]">
        Kharcha
      </p>
      <Suspense fallback={<p className="text-[var(--text-secondary)]">Loading…</p>}>
        <Onboarding />
      </Suspense>
    </main>
  );
}
