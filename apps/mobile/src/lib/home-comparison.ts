import { formatINR } from "./money";

/** Returns the concise comparison line for the Home monthly spending card. Amounts are in paise. */
export function homeComparison(
  currentPaise: number,
  previousPaise: number,
  hasHistoryBeforePrevious: boolean,
  currentMonth: boolean,
  previousMonthLabel: string,
): string | null {
  if (currentPaise === 0 && previousPaise === 0) return null;
  if (currentMonth && currentPaise === 0) return "Nothing spent yet this month";
  if (previousPaise === 0) {
    return hasHistoryBeforePrevious ? `No spending in ${previousMonthLabel}` : "First month on Kharcha";
  }
  const difference = currentPaise - previousPaise;
  if (difference === 0) return `Same as ${previousMonthLabel}`;
  const amount = formatINR(Math.abs(difference));
  const percentage = previousPaise >= 50_000 ? ` · ${Math.round((Math.abs(difference) / previousPaise) * 100)}%` : "";
  return `${amount} ${difference > 0 ? "more" : "less"} than ${previousMonthLabel}${percentage}`;
}
