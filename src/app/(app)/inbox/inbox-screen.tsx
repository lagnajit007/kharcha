"use client";

import { Inbox } from "lucide-react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { PaymentRow } from "@/components/payments/payment-row";
import { useOpenPayment } from "@/components/payments/payment-details";
import { formatINR } from "@/lib/money";
import { dayLabel, istDayKey } from "@/lib/payments/days";
import type { DuplicateGroup } from "@/lib/payments/inbox";
import type { Payment } from "@/lib/payments/types";

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="px-1">
        <h2 className="font-medium">{title}</h2>
        <p className="text-[length:var(--text-sm)] text-[var(--text-secondary)]">{hint}</p>
      </div>
      <div className="flex flex-col rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface)] p-1">
        {children}
      </div>
    </section>
  );
}

/** Inbox (PRD RV-1): what still needs attention. One-tap confirm arrives with M5. */
export function InboxScreen({
  untagged,
  duplicates,
}: {
  untagged: Payment[];
  duplicates: DuplicateGroup[];
}) {
  const openPayment = useOpenPayment();

  if (!untagged.length && !duplicates.length) {
    return (
      <div className="flex flex-1 items-center">
        <EmptyState
          title="All caught up"
          description="Payments that need items, matches or a quick check will wait here."
          icon={<Inbox width={24} height={24} strokeWidth={1.5} />}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pt-3">
      {untagged.length > 0 && (
        <Section
          title={`Needs items · ${untagged.length}`}
          hint="Tap a payment, then Edit to add what you bought."
        >
          {untagged.map((p) => (
            <PaymentRow key={p.id} payment={p} onOpen={openPayment} />
          ))}
        </Section>
      )}

      {duplicates.length > 0 && (
        <Section
          title={`Possible duplicates · ${duplicates.length}`}
          hint="Same amount within 2 days from another source. Delete the copy, or keep both."
        >
          {duplicates.map((d) => (
            <div
              key={d.payment.id}
              className="flex flex-col border-b border-[var(--border-subtle)] last:border-0"
            >
              <PaymentRow payment={d.payment} onOpen={openPayment} />
              <p className="px-2 pb-1 text-[length:var(--text-xs)] text-[var(--text-secondary)]">
                Looks like {d.candidates.length === 1 ? "this payment" : "one of these"}:
              </p>
              {d.candidates.map((c) => (
                <div key={c.id} className="pl-4">
                  <PaymentRow payment={c} onOpen={openPayment} />
                </div>
              ))}
              <span className="sr-only">
                {formatINR(d.payment.amountPaise)} on {dayLabel(istDayKey(d.payment.occurredAt))}
              </span>
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}
