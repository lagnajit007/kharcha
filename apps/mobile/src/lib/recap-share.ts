import { formatINR } from "@/lib/money";
import { appLabel } from "@/lib/starter";
import type { MonthlyRecap } from "@/db/repo";

export type RecapImagePayload = {
  title: string;
  monthLabel: string;
  totalLabel: string;
  statsLabel: string;
  highlights: { label: string; value: string }[];
  topItems: { name: string; amount: string }[];
};

export function buildRecapShareText(recap: MonthlyRecap, monthLabel: string): string {
  const pctTagged = recap.paymentCount > 0 ? Math.round((recap.taggedCount / recap.paymentCount) * 100) : 0;
  const lines = [
    `Kharcha — ${monthLabel} recap`,
    `Spent before refunds: ${formatINR(recap.totalPaise)} (${recap.paymentCount} payments, ${pctTagged}% tagged)`,
    recap.topItems.length
      ? `Top items: ${recap.topItems
          .slice(0, 3)
          .map((i) => `${i.name} (${formatINR(i.totalPaise)})`)
          .join(", ")}`
      : null,
    recap.topShop ? `Top shop: ${recap.topShop.name} (${formatINR(recap.topShop.totalPaise)})` : null,
    recap.topApp ? `Top UPI app: ${appLabel(recap.topApp.app)} (${formatINR(recap.topApp.totalPaise)})` : null,
  ].filter(Boolean);
  return lines.join("\n");
}

export function buildRecapImagePayload(recap: MonthlyRecap, monthLabel: string): RecapImagePayload {
  const pctTagged = recap.paymentCount > 0 ? Math.round((recap.taggedCount / recap.paymentCount) * 100) : 0;
  const highlights: { label: string; value: string }[] = [];
  if (recap.topShop) highlights.push({ label: "Top shop", value: `${recap.topShop.name} · ${formatINR(recap.topShop.totalPaise)}` });
  if (recap.topApp) highlights.push({ label: "Top UPI app", value: `${appLabel(recap.topApp.app)} · ${formatINR(recap.topApp.totalPaise)}` });
  highlights.push({ label: "Tagged", value: `${pctTagged}%` });

  return {
    title: `Kharcha — ${monthLabel} recap`,
    monthLabel,
    totalLabel: formatINR(recap.totalPaise),
    statsLabel: `${recap.paymentCount} payments · ${pctTagged}% tagged`,
    highlights,
    topItems: recap.topItems.slice(0, 3).map((item) => ({
      name: item.name,
      amount: formatINR(item.totalPaise),
    })),
  };
}
