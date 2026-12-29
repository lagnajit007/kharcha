import type { PaymentRow } from "@/db/repo";

export type OwedPersonGroup = {
  person: string;
  initial: string;
  totalPaise: number;
  rows: PaymentRow[];
};

export function groupOwedByPerson(rows: PaymentRow[]): OwedPersonGroup[] {
  const map = new Map<string, OwedPersonGroup>();
  for (const row of rows) {
    const label = (row.paidForName ?? row.shopName ?? "Someone").trim() || "Someone";
    const key = label.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.totalPaise += row.amountPaise;
      existing.rows.push(row);
    } else {
      map.set(key, {
        person: label,
        initial: label.slice(0, 1).toUpperCase(),
        totalPaise: row.amountPaise,
        rows: [row],
      });
    }
  }
  return [...map.values()].sort((a, b) => b.totalPaise - a.totalPaise);
}
