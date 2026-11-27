import { Suspense } from "react";
import type { Metadata } from "next";
import { requireOnboardedUser } from "@/lib/auth/session";
import { getOverview } from "@/lib/payments/overview";
import { InsightsScreen } from "./insights-screen";
import { TABS, type Tab } from "./tabs";

export const metadata: Metadata = { title: "Insights · Kharcha" };

/** Insights (PRD IN-2): breakdowns by item, category, shop and UPI app, each linking to its payments. */
async function InsightsLoader({ searchParams }: PageProps<"/insights">) {
  await requireOnboardedUser();
  const params = await searchParams;
  const isLastMonth = params.month === "last";
  const tab = (TABS as readonly string[]).includes(String(params.tab))
    ? (params.tab as Tab)
    : "items";
  const o = await getOverview(isLastMonth ? -1 : 0);
  return <InsightsScreen summary={o.summary} month={o.month} isLastMonth={isLastMonth} tab={tab} />;
}

export default function InsightsPage(props: PageProps<"/insights">) {
  return (
    <>
      <h1 className="pt-2 font-heading text-[length:var(--text-2xl)] font-semibold tracking-[var(--tracking-display)]">
        Insights
      </h1>
      <Suspense fallback={null}>
        <InsightsLoader {...props} />
      </Suspense>
    </>
  );
}
