"use client";

import { formatINR } from "@/lib/money";
import { UPI_APPS } from "@/lib/onboarding/onboarding";
import { formatTime } from "@/lib/payments/days";
import type { Payment } from "@/lib/payments/types";

export const appLabel = (app: string | null) =>
  UPI_APPS.find((a) => a.value === app)?.label ?? "UPI";

function itemSummary(p: Payment) {
  const names = p.lines.map((l) => l.itemName).filter(Boolean) as string[];
  if (!names.length) return null;
  return names.length <= 2
    ? names.join(", ")
    : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}

function Tag({
  children,
  tone = "muted",
}: {
  children: string;
  tone?: "muted" | "accent" | "warn";
}) {
  const cls =
    tone === "accent"
      ? "bg-[var(--accent-subtle)] text-[var(--accent-strong)]"
      : tone === "warn"
        ? "bg-[color-mix(in_oklab,var(--warning)_14%,transparent)] text-[var(--warning)]"
        : "bg-[var(--surface-muted)] text-[var(--text-secondary)]";
  return (
    <span
      className={`rounded-[var(--radius-pill)] px-2 py-0.5 text-[length:var(--text-xs)] font-medium ${cls}`}
    >
      {children}
    </span>
  );
}

/** One payment in a list. The whole row is a button that opens the detail drawer. */
export function PaymentRow({
  payment: p,
  onOpen,
}: {
  payment: Payment;
  onOpen: (p: Payment) => void;
}) {
  const items = itemSummary(p);
  const needsItems = p.status === "untagged" && !p.isTransfer;
  return (
    <button
      type="button"
      onClick={() => onOpen(p)}
      className="flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-control)] px-2 py-2.5 text-left hover:bg-[var(--surface-muted)]"
      data-testid="payment-row"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{p.shop?.name ?? "Unknown payee"}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-[length:var(--text-sm)] text-[var(--text-secondary)]">
          <span className="truncate">{items ?? (needsItems ? "No items yet" : "")}</span>
          {items && <span aria-hidden>·</span>}
          <span>
            {formatTime(p.occurredAt)} · {appLabel(p.upiApp)}
          </span>
        </span>
        {(p.isTransfer || needsItems || p.source === "statement") && (
          <span className="mt-0.5 flex gap-1.5">
            {p.isTransfer && <Tag tone="accent">Transfer</Tag>}
            {needsItems && <Tag tone="warn">Needs items</Tag>}
            {p.source === "statement" && <Tag>Statement</Tag>}
          </span>
        )}
      </span>
      <span
        className={`shrink-0 font-medium tabular-nums ${p.isTransfer ? "text-[var(--text-muted)] line-through decoration-1" : ""}`}
      >
        {p.direction === "credit" ? "+" : ""}
        {formatINR(p.amountPaise)}
      </span>
    </button>
  );
}
