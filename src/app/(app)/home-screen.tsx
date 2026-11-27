"use client";

import Link from "next/link";
import { ChevronRight, Inbox, Sparkles, Wallet } from "lucide-react";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { BreakdownList } from "@/components/payments/breakdown-list";
import { PaymentRow } from "@/components/payments/payment-row";
import { useOpenPayment } from "@/components/payments/payment-details";
import { formatINR } from "@/lib/money";
import { filtersToQuery } from "@/lib/payments/filters";

type HomeData = {
  month: string;
  previousMonth: string;
  totalPaise: number;
  previousTotal: number;
  change: { diffPaise: number; percent: number | null };
  paymentCount: number;
  categories: { id: string | null; name: string; totalPaise: number; share: number }[];
  topItems: {
    id: string | null;
    name: string;
    totalPaise: number;
    count: number;
    quantity: number;
  }[];
  recent: import("@/lib/payments/types").Payment[];
  inboxCount: number;
  hasSample: boolean;
  hasAnyPayments: boolean;
};

const link = (f: Parameters<typeof filtersToQuery>[0]) => `/transactions?${filtersToQuery(f)}`;

function Section({
  title,
  href,
  children,
}: {
  title: string;
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface)] p-3">
      <h2 className="flex items-center justify-between px-2 pt-1 font-medium">
        {title}
        {href && (
          <Link
            href={href}
            className="flex items-center text-[length:var(--text-sm)] text-[var(--accent)]"
          >
            See all <ChevronRight size={16} aria-hidden />
          </Link>
        )}
      </h2>
      {children}
    </section>
  );
}

export function HomeScreen({ data: d }: { data: HomeData }) {
  const openPayment = useOpenPayment();

  if (!d.hasAnyPayments) {
    return (
      <div className="flex flex-1 items-center">
        <EmptyState
          title="No spending yet"
          description="Add your first UPI payment, or load a sample month to see how Kharcha works."
          icon={<Wallet width={24} height={24} strokeWidth={1.5} />}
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

  const changeText =
    d.change.percent === null
      ? `Nothing last month`
      : `${d.change.percent > 0 ? "+" : ""}${d.change.percent}% vs ${d.previousMonth}`;

  return (
    <div className="flex flex-col gap-3 pt-3">
      {d.hasSample && (
        <Link
          href="/settings#sample-data"
          className="flex items-center gap-2 rounded-[var(--radius-control)] bg-[var(--accent-subtle)] px-3 py-2 text-[length:var(--text-sm)] text-[var(--accent-strong)]"
          data-testid="sample-banner"
        >
          <Sparkles size={16} aria-hidden />
          <span className="flex-1">You&apos;re seeing sample data.</span>
          <span className="font-medium underline">Remove</span>
        </Link>
      )}

      <section
        aria-label={`Spent in ${d.month}`}
        className="flex flex-col gap-1 rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <span className="text-[length:var(--text-sm)] text-[var(--text-secondary)]">
          Spent in {d.month}
        </span>
        <span
          className="font-heading text-[length:var(--text-5xl)] leading-[var(--leading-display)] font-semibold tracking-[var(--tracking-display)]"
          data-testid="month-total"
          data-paise={d.totalPaise}
        >
          <AnimatedCounter value={Math.round(d.totalPaise / 100)} prefix="₹" locale="en-IN" />
        </span>
        <span className="flex flex-wrap items-center gap-2 text-[length:var(--text-sm)] text-[var(--text-secondary)]">
          <span
            className={`rounded-[var(--radius-pill)] px-2 py-0.5 font-medium ${
              d.change.diffPaise > 0
                ? "bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] text-[var(--danger)]"
                : "bg-[color-mix(in_oklab,var(--success)_12%,transparent)] text-[var(--success)]"
            }`}
          >
            {changeText}
          </span>
          <span>
            {d.paymentCount} payments · {formatINR(d.previousTotal)} in {d.previousMonth}
          </span>
        </span>
      </section>

      {d.inboxCount > 0 && (
        <Link
          href="/inbox"
          className="flex items-center gap-3 rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-subtle)] text-[var(--accent-strong)]">
            <Inbox size={20} aria-hidden />
          </span>
          <span className="flex flex-1 flex-col">
            <span className="font-medium">
              {d.inboxCount} {d.inboxCount === 1 ? "payment needs" : "payments need"} a look
            </span>
            <span className="text-[length:var(--text-sm)] text-[var(--text-secondary)]">
              Add items or clear possible duplicates
            </span>
          </span>
          <ChevronRight size={20} aria-hidden className="text-[var(--text-muted)]" />
        </Link>
      )}

      {d.categories.length > 0 && (
        <Section title="Spend by category" href="/insights?tab=categories">
          <BreakdownList
            label="Spend by category"
            rows={d.categories.slice(0, 6).map((c) => ({
              key: c.id ?? "none",
              name: c.name,
              totalPaise: c.totalPaise,
              share: c.share,
              href: c.id ? link({ category: c.id }) : "/inbox",
            }))}
          />
        </Section>
      )}

      {d.topItems.length > 0 && (
        <Section title="Top items" href="/insights?tab=items">
          <BreakdownList
            label="Top items"
            rows={d.topItems.map((i) => ({
              key: i.id ?? "none",
              name: i.name,
              totalPaise: i.totalPaise,
              share: 0,
              meta: i.quantity > i.count ? `${i.quantity} bought` : `${i.count}×`,
              href: i.id ? link({ item: i.id }) : undefined,
            }))}
          />
        </Section>
      )}

      <Section title="Recent payments" href="/transactions">
        <div className="flex flex-col">
          {d.recent.map((p) => (
            <PaymentRow key={p.id} payment={p} onOpen={openPayment} />
          ))}
        </div>
      </Section>
    </div>
  );
}

export type { HomeData };
