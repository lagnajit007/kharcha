import { Suspense } from "react";
import type { Metadata } from "next";
import { requireOnboardedUser } from "@/lib/auth/session";
import { getQuickAddContext } from "@/lib/quick-add/context";
import { AddScreen } from "./add-screen";

export const metadata: Metadata = { title: "Add a payment · Kharcha" };

/** Loads shops, items and shop memory for the signed-in user (request-time, behind Suspense). */
async function AddLoader() {
  const { user } = await requireOnboardedUser();
  const context = await getQuickAddContext(user.id);
  return <AddScreen context={context} />;
}

export default function AddPage() {
  return (
    <>
      <h1 className="pt-2 font-heading text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-display)]">
        Add a payment
      </h1>
      <Suspense fallback={null}>
        <AddLoader />
      </Suspense>
    </>
  );
}
