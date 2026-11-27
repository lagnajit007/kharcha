import { Suspense } from "react";
import type { Metadata } from "next";
import { PaymentDetailsProvider } from "@/components/payments/payment-details";
import { requireOnboardedUser } from "@/lib/auth/session";
import { parseFilters } from "@/lib/payments/filters";
import { PAYMENT_LIMIT, getNames, getPayments } from "@/lib/payments/queries";
import { getQuickAddContext } from "@/lib/quick-add/context";
import { PaymentsScreen } from "./payments-screen";

export const metadata: Metadata = { title: "Payments · Kharcha" };

async function PaymentsLoader({ searchParams }: PageProps<"/transactions">) {
  const { user } = await requireOnboardedUser();
  const [payments, names, context, params] = await Promise.all([
    getPayments(),
    getNames(),
    getQuickAddContext(user.id),
    searchParams,
  ]);
  return (
    <PaymentDetailsProvider context={context}>
      <PaymentsScreen
        payments={payments}
        initialFilters={parseFilters(params)}
        lists={names.lists}
        now={new Date().toISOString()}
        capped={payments.length >= PAYMENT_LIMIT}
      />
    </PaymentDetailsProvider>
  );
}

export default function TransactionsPage(props: PageProps<"/transactions">) {
  return (
    <>
      <h1 className="pt-2 font-heading text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-display)]">
        Payments
      </h1>
      <Suspense fallback={null}>
        <PaymentsLoader {...props} />
      </Suspense>
    </>
  );
}
