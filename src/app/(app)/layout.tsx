import { Suspense, type ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import FloatingNav from "@/components/ui/floating-nav";
import { getUser, requireOnboardedUser } from "@/lib/auth/session";
import { buildInbox } from "@/lib/payments/inbox";
import { getPayments } from "@/lib/payments/queries";

/** Signed in and onboarded, or redirect. Reads the session, so it sits behind Suspense. */
async function AppGate({ children }: { children: ReactNode }) {
  await requireOnboardedUser();
  return children;
}

/** The nav with the live Inbox count (PRD RV-1 badge). Shares the per-request payments cache. */
async function NavWithCount() {
  const user = await getUser();
  const count = user ? buildInbox(await getPayments()).count : 0;
  return <FloatingNav inboxCount={count} />;
}

/**
 * Signed-in app shell. The header and nav are in the static shell and paint instantly;
 * the page streams in once the session is checked. Sign-in and onboarding live outside
 * this group, so they get no nav.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      <AppHeader />
      <main className="flex flex-1 flex-col px-4 pb-[112px]">
        <Suspense fallback={<div aria-busy="true" className="flex-1" />}>
          <AppGate>{children}</AppGate>
        </Suspense>
      </main>
      <Suspense fallback={<FloatingNav inboxCount={0} />}>
        <NavWithCount />
      </Suspense>
    </div>
  );
}
