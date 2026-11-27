"use client";

import { useState } from "react";
import { Button } from "@/components/arc/button/button";
import { GoogleMark } from "@/components/google-mark";
import { createClient } from "@/lib/supabase/client";

/** Starts Google OAuth. Google returns to /auth/callback on whichever site this runs on. */
export function GoogleSignInButton({ next }: { next?: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function signIn() {
    setLoading(true);
    setError(false);
    const callback = new URL("/auth/callback", window.location.origin);
    if (next) callback.searchParams.set("next", next);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString() },
    });
    // On success the browser is already navigating to Google.
    if (error) {
      setLoading(false);
      setError(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        size="lg"
        loading={loading}
        onClick={signIn}
        className="w-full"
        data-testid="google-sign-in"
      >
        <span className="flex items-center justify-center gap-2">
          <GoogleMark />
          Continue with Google
        </span>
      </Button>
      {error && (
        <p role="alert" className="text-center text-[length:var(--text-sm)] text-[var(--danger)]">
          Couldn&apos;t reach Google. Check your connection and try again.
        </p>
      )}
    </div>
  );
}
