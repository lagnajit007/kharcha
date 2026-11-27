import { Suspense } from "react";
import type { Metadata } from "next";
import { PaymentDetailsProvider } from "@/components/payments/payment-details";
import { requireOnboardedUser } from "@/lib/auth/session";
import { buildInbox } from "@/lib/payments/inbox";
import { getPayments } from "@/lib/payments/queries";
import { getQuickAddContext } from "@/lib/quick-add/context";
import { InboxScreen } from "./inbox-screen";

export const metadata: Metadata = { title: "Inbox · Kharcha" };

async function InboxLoader() {
  const { user } = await requireOnboardedUser();
  const [payments, context] = await Promise.all([getPayments(), getQuickAddContext(user.id)]);
  const inbox = buildInbox(payments);
  return (
    <PaymentDetailsProvider context={context}>
      <InboxScreen untagged={inbox.untagged} duplicates={inbox.duplicates} />
    </PaymentDetailsProvider>
  );
}

export default function InboxPage() {
  return (
    <>
      <h1 className="pt-2 font-heading text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-display)]">
        Inbox
      </h1>
      <Suspense fallback={null}>
        <InboxLoader />
      </Suspense>
    </>
  );
}
