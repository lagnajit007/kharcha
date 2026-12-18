import { formatINR } from "@/lib/money";
import type { SplitState } from "@/lib/split";

/** Describe the existing save guard without changing payment validation. */
export function paymentHint(raw: string, amount: number | null, shop: string, split: SplitState | null) {
  if (!amount) return raw.trim() ? "Use a positive amount with up to two decimal places" : "Enter a payment amount";
  if (split?.state === "left") return `${formatINR(split.diff)} left to assign`;
  if (split?.state === "over") return `${formatINR(split.diff)} over the total`;
  if (!shop.trim()) return "Choose a shop or enter who you paid";
  return undefined;
}
