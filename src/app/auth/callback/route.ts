import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH, safeNextPath } from "@/lib/auth/paths";

/**
 * Google sends the user back here with a one-time code. Exchange it for a session cookie,
 * then continue to the page they wanted (the app layout sends new users to onboarding).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }

  // Cancelled consent, expired code, or a provider error.
  const url = new URL(SIGN_IN_PATH, origin);
  url.searchParams.set("error", searchParams.get("error") ? "cancelled" : "failed");
  return NextResponse.redirect(url);
}
