"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/paths";

export async function signOut() {
  const supabase = await createClient();
  // Only this device: other phones or browsers stay signed in.
  await supabase.auth.signOut({ scope: "local" });
  redirect(SIGN_IN_PATH);
}
