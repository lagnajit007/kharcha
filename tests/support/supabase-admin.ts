/**
 * Test-only helpers that talk to the real Supabase project with the service-role key.
 * Used by the opt-in live RLS test and the Playwright signed-in setup. Never imported by app code.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

export function loadEnv() {
  const file = join(__dirname, "..", "..", ".env.local");
  const env: Record<string, string> = { ...(process.env as Record<string, string>) };
  if (existsSync(file)) {
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export function hasLiveCredentials() {
  const { url, anonKey, serviceKey } = loadEnv();
  return Boolean(url && anonKey && serviceKey);
}

function admin() {
  const { url, serviceKey } = loadEnv();
  return createClient(url!, serviceKey!, { auth: { persistSession: false } });
}

/** Creates (or recreates) a confirmed email/password user. Password is random per run. */
export async function createTestUser(email: string, name = "Test User") {
  const db = admin();
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  const old = list?.users.find((u) => u.email === email);
  if (old) await db.auth.admin.deleteUser(old.id);

  const password = randomBytes(24).toString("base64url");
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  return { id: data.user.id, email, password };
}

export async function deleteTestUser(id: string) {
  await admin().auth.admin.deleteUser(id);
}

/** Marks a test user as onboarded so app routes open directly. */
export async function markOnboarded(userId: string) {
  const { error } = await admin()
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString(), upi_apps: ["gpay", "bhim"] })
    .eq("id", userId);
  if (error) throw new Error(`markOnboarded failed: ${error.message}`);
}

/** A plain supabase-js client signed in as the given user (for RLS checks). */
export async function signedInClient(email: string, password: string) {
  const { url, anonKey } = loadEnv();
  const client = createClient(url!, anonKey!, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`signIn failed: ${error.message}`);
  return client;
}

/** Signs in and returns the auth cookies exactly as @supabase/ssr would set them in a browser. */
export async function sessionCookies(email: string, password: string) {
  const { url, anonKey } = loadEnv();
  const jar = new Map<string, string>();
  const client = createServerClient(url!, anonKey!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => jar.set(name, value)),
    },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`signIn failed: ${error.message}`);
  return [...jar].map(([name, value]) => ({ name, value }));
}
