import { isSpend, type Payment } from "./types";

/** PRD §8 matching rule: same amount and direction, dates within ±2 days. */
const MATCH_WINDOW_MS = 2 * 86_400_000;

export type DuplicateGroup = { payment: Payment; candidates: Payment[] };

/**
 * What needs attention (PRD RV-1): payments without items, and payments that look like the same
 * money recorded twice from different sources (e.g. a quick add and a statement row).
 * Transfers to confirm and unmatched orders arrive with statement import (M5).
 */
export function buildInbox(payments: Payment[]) {
  const live = payments.filter((p) => !p.isTransfer);
  const duplicates: DuplicateGroup[] = [];
  const inDuplicate = new Set<string>();

  // Rows from a statement (or any non-manual source) look for a manual twin.
  for (const p of live.filter((x) => x.source !== "manual")) {
    const t = Date.parse(p.occurredAt);
    const candidates = live.filter(
      (c) =>
        c.id !== p.id &&
        c.source !== p.source &&
        c.amountPaise === p.amountPaise &&
        c.direction === p.direction &&
        Math.abs(Date.parse(c.occurredAt) - t) <= MATCH_WINDOW_MS,
    );
    if (candidates.length) {
      duplicates.push({ payment: p, candidates });
      inDuplicate.add(p.id);
    }
  }

  const untagged = live.filter(
    (p) => isSpend(p) && p.status === "untagged" && !inDuplicate.has(p.id),
  );
  const newest = (a: { occurredAt: string }, b: { occurredAt: string }) =>
    b.occurredAt.localeCompare(a.occurredAt);
  untagged.sort(newest);
  duplicates.sort((a, b) => newest(a.payment, b.payment));

  return { untagged, duplicates, count: untagged.length + duplicates.length };
}
