"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChartColumn } from "lucide-react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs";
import { BreakdownList, type BreakdownItem } from "@/components/payments/breakdown-list";
import { appLabel } from "@/components/payments/payment-row";
import { formatINR } from "@/lib/money";
import { filtersToQuery, type Filters } from "@/lib/payments/filters";
import type { BreakdownRow, Summary } from "@/lib/payments/summary";
import type { Tab } from "./tabs";

const link = (f: Filters) => `/transactions?${filtersToQuery(f)}`;

function rows(
  list: BreakdownRow[],
  toHref: (id: string) => string,
  meta?: (r: BreakdownRow) => string,
) {
  return list.map((r): BreakdownItem => ({
    key: r.id ?? "none",
    name: r.name,
    totalPaise: r.totalPaise,
    share: r.share,
    meta: meta?.(r),
    // Untagged spend has no item/category: send people to the Inbox to tag it.
    href: r.id ? toHref(r.id) : "/inbox",
  }));
}

export function InsightsScreen({
  summary,
  month,
  isLastMonth,
  tab,
}: {
  summary: Summary;
  month: string;
  isLastMonth: boolean;
  tab: Tab;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const go = (next: { tab?: Tab; last?: boolean }) => {
    const p = new URLSearchParams();
    const t = next.tab ?? tab;
    const last = next.last ?? isLastMonth;
    if (t !== "items") p.set("tab", t);
    if (last) p.set("month", "last");
    router.replace(p.size ? `${pathname}?${p}` : pathname, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-4 pt-3">
      <SegmentedControl
        label="Period"
        fullWidth
        options={[
          { value: "this", label: "This month" },
          { value: "last", label: "Last month" },
        ]}
        value={isLastMonth ? "last" : "this"}
        onValueChange={(v) => go({ last: v === "last" })}
      />

      {summary.totalPaise === 0 ? (
        <EmptyState
          title={`Nothing spent in ${month}`}
          description="Once you have a few payments, see spend by item, category, shop and UPI app."
          icon={<ChartColumn width={24} height={24} strokeWidth={1.5} />}
          action={
            <Link href="/settings#sample-data" className="font-medium text-[var(--accent)]">
              Try sample data
            </Link>
          }
        />
      ) : (
        <>
          <p className="px-1">
            <span className="text-[var(--text-secondary)]">{month}: </span>
            <span
              className="font-heading text-[length:var(--text-2xl)] font-semibold"
              data-testid="insights-total"
            >
              {formatINR(summary.totalPaise)}
            </span>
            <span className="text-[var(--text-secondary)]">
              {" "}
              across {summary.paymentCount} payments
            </span>
          </p>

          <Tabs value={tab} onValueChange={(v) => go({ tab: v as Tab })}>
            <TabsList aria-label="Breakdown">
              <TabsTrigger value="items">Items</TabsTrigger>
              <TabsTrigger value="categories">Categories</TabsTrigger>
              <TabsTrigger value="shops">Shops</TabsTrigger>
              <TabsTrigger value="apps">UPI apps</TabsTrigger>
            </TabsList>
            <TabsContent value="items">
              <BreakdownList
                label="Spend by item"
                rows={rows(
                  summary.byItem,
                  (id) => link({ item: id }),
                  (r) => (r.quantity > r.count ? `${r.quantity} bought` : `${r.count}×`),
                )}
              />
            </TabsContent>
            <TabsContent value="categories">
              <BreakdownList
                label="Spend by category"
                rows={rows(summary.byCategory, (id) => link({ category: id }))}
              />
            </TabsContent>
            <TabsContent value="shops">
              <BreakdownList
                label="Spend by shop"
                rows={rows(
                  summary.byShop,
                  (id) => link({ shop: id }),
                  (r) => `${r.count} payments`,
                )}
              />
            </TabsContent>
            <TabsContent value="apps">
              <BreakdownList
                label="Spend by UPI app"
                rows={rows(
                  summary.byApp,
                  (id) => link({ app: id }),
                  (r) => `${r.count} payments`,
                ).map((r) => ({ ...r, name: appLabel(r.key) }))}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
