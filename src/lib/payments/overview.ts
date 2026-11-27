import "server-only";
import { monthName, monthRange } from "./days";
import { buildInbox } from "./inbox";
import { getNames, getPayments, getSpendRows, hasSampleData } from "./queries";
import { compareMonths, summarize } from "./summary";

/** Everything Home and Insights need for a month (offset 0 = this month, -1 = last month). */
export async function getOverview(offset = 0, now = new Date()) {
  const current = monthRange(now, offset);
  const previous = monthRange(now, offset - 1);
  const [rows, prevRows, names, payments, sample] = await Promise.all([
    getSpendRows(current.from, current.to),
    getSpendRows(previous.from, previous.to),
    getNames(),
    getPayments(),
    hasSampleData(),
  ]);
  const summary = summarize(rows, names);
  const previousTotal = summarize(prevRows, names).totalPaise;
  return {
    month: monthName(now, offset),
    previousMonth: monthName(now, offset - 1),
    summary,
    previousTotal,
    change: compareMonths(summary.totalPaise, previousTotal),
    payments,
    inbox: buildInbox(payments),
    hasSample: sample,
    hasAnyPayments: payments.length > 0,
  };
}

export type Overview = Awaited<ReturnType<typeof getOverview>>;
