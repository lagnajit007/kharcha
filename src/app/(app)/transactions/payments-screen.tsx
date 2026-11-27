"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReceiptText, SearchX } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import { ChipGroup } from "@/components/arc/chip-group/chip-group";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { PaymentRow } from "@/components/payments/payment-row";
import { useOpenPayment } from "@/components/payments/payment-details";
import { formatINR } from "@/lib/money";
import { UPI_APPS } from "@/lib/onboarding/onboarding";
import { groupByDay } from "@/lib/payments/days";
import { applyFilters, filtersToQuery, hasFilters, type Filters } from "@/lib/payments/filters";
import { isSpend, type Payment } from "@/lib/payments/types";

const ALL = "all";

type Option = { id: string; name: string };

export function PaymentsScreen({
  payments,
  initialFilters,
  lists,
  now,
  capped,
}: {
  payments: Payment[];
  initialFilters: Filters;
  lists: { shops: Option[]; categories: Option[]; items: Option[] };
  /** Server time, so "Today"/"Yesterday" match between server render and hydration. */
  now: string;
  /** True when only the latest payments were loaded. */
  capped: boolean;
}) {
  const pathname = usePathname();
  const openPayment = useOpenPayment();
  const [filters, setFilters] = useState<Filters>(initialFilters);

  function update(next: Filters) {
    setFilters(next);
    const q = filtersToQuery(next);
    // Keep the URL shareable without a server round trip per keystroke: filtering happens here,
    // and Next keeps useSearchParams in sync with history.replaceState.
    window.history.replaceState(null, "", q ? `${pathname}?${q}` : pathname);
  }
  const set = (key: keyof Filters, value: string | undefined) =>
    update({ ...filters, [key]: value && value !== ALL ? value : undefined });

  const results = useMemo(() => applyFilters(payments, filters), [payments, filters]);
  const groups = useMemo(() => groupByDay(results, new Date(now)), [results, now]);
  const spent = results.filter(isSpend).reduce((s, p) => s + p.amountPaise, 0);

  const usedApps = UPI_APPS.filter((a) => payments.some((p) => p.upiApp === a.value));
  const toOptions = (list: Option[], all: string) => [
    { value: ALL, label: all },
    ...list.map((o) => ({ value: o.id, label: o.name })),
  ];

  // A shared or linked filtered list keeps its search UI even before any payments exist.
  if (!payments.length && !hasFilters(initialFilters)) {
    return (
      <div className="flex flex-1 items-center">
        <EmptyState
          title="No payments yet"
          description="Every UPI payment you add or import shows up here, grouped by day."
          icon={<ReceiptText width={24} height={24} strokeWidth={1.5} />}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href="/add"
                className="flex min-h-11 items-center rounded-[var(--radius-pill)] bg-[var(--accent)] px-4 font-medium text-[var(--accent-foreground)]"
              >
                Add a payment
              </Link>
              <Link
                href="/settings#sample-data"
                className="flex min-h-11 items-center rounded-[var(--radius-pill)] border border-[var(--border)] px-4 font-medium"
              >
                Try sample data
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pt-3">
      <Input
        label="Search"
        type="search"
        placeholder="Shop, item or note"
        value={filters.q ?? ""}
        onChange={(e) => set("q", e.target.value || undefined)}
      />

      {usedApps.length > 1 && (
        <ChipGroup
          label="UPI app"
          multiple={false}
          options={usedApps}
          value={filters.app ? [filters.app] : []}
          onValueChange={(v) => set("app", v[0])}
        />
      )}

      <div className="grid grid-cols-2 gap-2">
        <Select
          label="Shop"
          options={toOptions(lists.shops, "All shops")}
          value={filters.shop ?? ALL}
          onValueChange={(v) => set("shop", v)}
        />
        <Select
          label="Category"
          options={toOptions(lists.categories, "All categories")}
          value={filters.category ?? ALL}
          onValueChange={(v) => set("category", v)}
        />
        <div className="col-span-2">
          <Select
            label="Item"
            options={toOptions(lists.items, "All items")}
            value={filters.item ?? ALL}
            onValueChange={(v) => set("item", v)}
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-[length:var(--text-sm)] text-[var(--text-secondary)]">
        <span data-testid="results-summary">
          {results.length} {results.length === 1 ? "payment" : "payments"} · {formatINR(spent)}{" "}
          spent
        </span>
        {hasFilters(filters) && (
          <Button variant="ghost" size="sm" onClick={() => update({})}>
            Clear filters
          </Button>
        )}
      </div>

      {capped && (
        <p className="px-1 text-[length:var(--text-xs)] text-[var(--text-secondary)]">
          Showing your latest 1,000 payments.
        </p>
      )}

      {groups.length ? (
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label} className="flex flex-col">
              <h2 className="flex items-baseline justify-between px-2 pb-1 text-[length:var(--text-sm)] font-medium text-[var(--text-secondary)]">
                <span>{g.label}</span>
                <span className="tabular-nums">{formatINR(g.spendPaise)}</span>
              </h2>
              <div className="flex flex-col rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface)] p-1">
                {g.payments.map((p) => (
                  <PaymentRow key={p.id} payment={p} onOpen={openPayment} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No matching payments"
          description="Try another search or clear the filters."
          icon={<SearchX width={24} height={24} strokeWidth={1.5} />}
          action={
            <Button variant="secondary" onClick={() => update({})}>
              Clear filters
            </Button>
          }
        />
      )}
    </div>
  );
}
