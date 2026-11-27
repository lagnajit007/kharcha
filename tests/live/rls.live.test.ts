/**
 * Opt-in smoke test against the real Supabase project: RUN_LIVE_DB_TESTS=1 npm test -- live
 * Creates two throwaway users, checks one can't see the other's rows, then deletes both.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestUser,
  deleteTestUser,
  hasLiveCredentials,
  signedInClient,
} from "../support/supabase-admin";

const enabled = process.env.RUN_LIVE_DB_TESTS === "1" && hasLiveCredentials();

describe.skipIf(!enabled)("live row-level security", () => {
  const stamp = Date.now();
  let a: Awaited<ReturnType<typeof createTestUser>>;
  let b: Awaited<ReturnType<typeof createTestUser>>;

  beforeAll(async () => {
    a = await createTestUser(`rls-a-${stamp}@kharcha.test`, "RLS A");
    b = await createTestUser(`rls-b-${stamp}@kharcha.test`, "RLS B");
  }, 30_000);

  afterAll(async () => {
    if (a) await deleteTestUser(a.id);
    if (b) await deleteTestUser(b.id);
  });

  it("gives each new user a profile and default categories", async () => {
    const asA = await signedInClient(a.email, a.password);
    const { data: profile } = await asA.from("profiles").select("id").single();
    expect(profile?.id).toBe(a.id);
    const { count } = await asA.from("categories").select("*", { count: "exact", head: true });
    expect(count).toBe(10);
  });

  it("hides user A's rows from user B", async () => {
    const asA = await signedInClient(a.email, a.password);
    const { data: shop, error } = await asA
      .from("shops")
      .insert({ user_id: a.id, display_name: "Live test shop" })
      .select("id")
      .single();
    expect(error).toBeNull();

    const asB = await signedInClient(b.email, b.password);
    const { data: seen } = await asB.from("shops").select("id").eq("id", shop!.id);
    expect(seen).toEqual([]);
    const { data: profiles } = await asB.from("profiles").select("id");
    expect(profiles?.map((p) => p.id)).toEqual([b.id]);

    const { error: insertError } = await asB
      .from("shops")
      .insert({ user_id: a.id, display_name: "sneaky" });
    expect(insertError).not.toBeNull();
  });
});
