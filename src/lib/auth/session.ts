import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ONBOARDING_PATH, SIGN_IN_PATH } from "./paths";

/**
 * The signed-in user, verified with Supabase (not just read from the cookie), or null.
 * cache() shares one lookup per request between the layout gate and the page.
 */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getProfile = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, email, upi_apps, onboarded_at")
    .eq("id", userId)
    .maybeSingle();
  return data;
});

/** For app pages: signed in and onboarded, or redirect. Must run inside a Suspense boundary. */
export async function requireOnboardedUser() {
  const user = await getUser();
  if (!user) redirect(SIGN_IN_PATH);
  const profile = await getProfile(user.id);
  if (!profile?.onboarded_at) redirect(ONBOARDING_PATH);
  return { user, profile };
}
