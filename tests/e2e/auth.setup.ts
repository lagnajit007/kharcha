import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { test as setup } from "@playwright/test";
import {
  createTestUser,
  hasLiveCredentials,
  markOnboarded,
  sessionCookies,
} from "../support/supabase-admin";
import { SIGN_OUT_STATE, STORAGE_STATE, signedInEnabled } from "./signed-in";

/** One dedicated e2e account, recreated each run with a fresh random password. */
const E2E_EMAIL = "e2e@kharcha.test";

setup("sign in the e2e test user", async ({ baseURL }) => {
  setup.skip(!signedInEnabled || !hasLiveCredentials(), "E2E_SIGNED_IN is not set");

  const user = await createTestUser(E2E_EMAIL, "E2E Tester");
  await markOnboarded(user.id);
  const { hostname } = new URL(baseURL!);
  mkdirSync(dirname(STORAGE_STATE), { recursive: true });
  // Two separate sessions: the sign-out test ends its own without logging out the others.
  for (const file of [STORAGE_STATE, SIGN_OUT_STATE]) {
    const cookies = await sessionCookies(user.email, user.password);
    writeFileSync(
      file,
      JSON.stringify({
        cookies: cookies.map(({ name, value }) => ({
          name,
          value,
          domain: hostname,
          path: "/",
          expires: -1,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        })),
        origins: [],
      }),
    );
  }
});
