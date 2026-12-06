import { and, eq, gt, lte, sql } from "drizzle-orm";
import { payment } from "@/db/schema";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";

export const ACCOUNT_BALANCE_STATE_KEY = "capture.accountBalances";
export const BALANCE_GAPS_KEY = "capture.balanceGaps";
const GAP_TOLERANCE_PAISE = 100; // ignore <= Re 1 rounding noise

export type AccountBalanceRecord = {
  accountKey: string;
  last4: string;
  bank: string | null;
  balancePaise: number;
  observedAt: number;
};

export type BalanceGapSuggestion = {
  id: string;
  accountKey: string;
  last4: string;
  bank: string | null;
  missingPaise: number;
  detectedAt: number;
};

export function computeBalanceGap({
  prevBalancePaise,
  newBalancePaise,
  capturedDebitPaiseBetween,
  capturedCreditPaiseBetween,
}: {
  prevBalancePaise: number;
  newBalancePaise: number;
  capturedDebitPaiseBetween: number;
  capturedCreditPaiseBetween: number;
}): number {
  const expected = prevBalancePaise - capturedDebitPaiseBetween + capturedCreditPaiseBetween;
  const unexplainedDrop = expected - newBalancePaise;
  return unexplainedDrop > GAP_TOLERANCE_PAISE ? unexplainedDrop : 0;
}

function readBalanceMap(db: Db): Record<string, AccountBalanceRecord> {
  try {
    const raw = getSetting(db, ACCOUNT_BALANCE_STATE_KEY, "{}");
    return JSON.parse(raw) as Record<string, AccountBalanceRecord>;
  } catch {
    return {};
  }
}

export function listPendingBalanceGaps(db: Db): BalanceGapSuggestion[] {
  try {
    const raw = getSetting(db, BALANCE_GAPS_KEY, "[]");
    const list = JSON.parse(raw) as BalanceGapSuggestion[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function dismissBalanceGap(db: Db, id: string) {
  const next = listPendingBalanceGaps(db).filter((g) => g.id !== id);
  setSetting(db, BALANCE_GAPS_KEY, JSON.stringify(next));
}

/**
 * Tracks running balance per `(bank, last4)` account and creates a reviewable (never auto-created)
 * suggestion card if consecutive balances drop by more than captured debits explain.
 */
export function recordAccountBalanceAndDetectGap(
  tx: Db,
  params: {
    accountId: number | null;
    bank: string | null;
    last4: string | null;
    newBalancePaise: number | null;
    occurredAt: number;
  },
): BalanceGapSuggestion | null {
  if (!params.last4 || params.newBalancePaise === null || params.newBalancePaise < 0) return null;
  const accountKey = `${params.bank ?? "Bank"}:${params.last4}`;
  const map = readBalanceMap(tx);
  const prev = map[accountKey];

  let createdGap: BalanceGapSuggestion | null = null;
  if (prev && params.occurredAt > prev.observedAt) {
    let debitSum = 0;
    let creditSum = 0;
    if (params.accountId !== null) {
      const sums = tx
        .select({
          debits: sql<number>`coalesce(sum(case when ${payment.direction} = 'debit' then ${payment.amountPaise} else 0 end), 0)`,
          credits: sql<number>`coalesce(sum(case when ${payment.direction} = 'credit' then ${payment.amountPaise} else 0 end), 0)`,
        })
        .from(payment)
        .where(
          and(
            eq(payment.accountId, params.accountId),
            gt(payment.occurredAt, prev.observedAt),
            lte(payment.occurredAt, params.occurredAt),
          ),
        )
        .get();
      debitSum = Number(sums?.debits ?? 0);
      creditSum = Number(sums?.credits ?? 0);
    }

    const missing = computeBalanceGap({
      prevBalancePaise: prev.balancePaise,
      newBalancePaise: params.newBalancePaise,
      capturedDebitPaiseBetween: debitSum,
      capturedCreditPaiseBetween: creditSum,
    });

    if (missing > 0) {
      createdGap = {
        id: `${accountKey}:${params.occurredAt}`,
        accountKey,
        last4: params.last4,
        bank: params.bank,
        missingPaise: missing,
        detectedAt: params.occurredAt,
      };
      const existing = listPendingBalanceGaps(tx).filter((g) => g.accountKey !== accountKey);
      setSetting(tx, BALANCE_GAPS_KEY, JSON.stringify([createdGap, ...existing].slice(0, 5)));
    }
  }

  if (!prev || params.occurredAt >= prev.observedAt) {
    map[accountKey] = {
      accountKey,
      last4: params.last4,
      bank: params.bank,
      balancePaise: params.newBalancePaise,
      observedAt: params.occurredAt,
    };
    setSetting(tx, ACCOUNT_BALANCE_STATE_KEY, JSON.stringify(map));
  }

  return createdGap;
}
