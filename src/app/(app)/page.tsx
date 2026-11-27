import { Suspense } from "react";
import { PaymentDetailsProvider } from "@/components/payments/payment-details";
import { requireOnboardedUser } from "@/lib/auth/session";
import { getOverview } from "@/lib/payments/overview";
import { getQuickAddContext } from "@/lib/quick-add/context";
import { HomeScreen } from "./home-screen";

/** Home (PRD IN-1): "where did my money go this month?" */
async function HomeLoader() {
  const { user } = await requireOnboardedUser();
  const [o, context] = await Promise.all([getOverview(0), getQuickAddContext(user.id)]);
  return (
    <PaymentDetailsProvider context={context}>
      <HomeScreen
        data={{
          month: o.month,
          previousMonth: o.previousMonth,
          totalPaise: o.summary.totalPaise,
          previousTotal: o.previousTotal,
          change: o.change,
          paymentCount: o.summary.paymentCount,
          categories: o.summary.byCategory,
          topItems: o.summary.topItems,
          recent: o.payments.slice(0, 5),
          inboxCount: o.inbox.count,
          hasSample: o.hasSample,
          hasAnyPayments: o.hasAnyPayments,
        }}
      />
    </PaymentDetailsProvider>
  );
}

export default function HomePage() {
  return (
    <>
      <h1 className="pt-2 font-heading text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-display)]">
        Home
      </h1>
      <Suspense fallback={null}>
        <HomeLoader />
      </Suspense>
    </>
  );
}
