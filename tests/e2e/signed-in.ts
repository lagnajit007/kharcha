import { join } from "node:path";
import { test } from "@playwright/test";

/** Written by auth.setup.ts when E2E_SIGNED_IN=1 (needs a dedicated test user in Supabase). */
export const STORAGE_STATE = join(__dirname, "..", "..", "playwright", ".auth", "user.json");

/** A second, separate session for the test that signs out. */
export const SIGN_OUT_STATE = join(__dirname, "..", "..", "playwright", ".auth", "sign-out.json");

export const signedInEnabled = process.env.E2E_SIGNED_IN === "1";

/** Call at the top of a spec that needs a signed-in, onboarded user. */
export function requireSignedIn() {
  // Spec files load before the setup project writes the session, so gate on the flag only.
  test.skip(!signedInEnabled, "Signed-in tests need E2E_SIGNED_IN=1 (see docs/SETUP.md)");
  test.use({ storageState: STORAGE_STATE });
}
