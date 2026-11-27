/** One row of the `spend_lines` view: transfers and credits are already excluded there. */
export type SpendRow = {
  transactionId: string;
  occurredAt: string;
  shopId: string | null;
  upiApp: string | null;
  itemId: string | null;
  categoryId: string | null;
  quantity: number;
  amountPaise: number;
};

export type BreakdownRow = {
  id: string | null;
  name: string;
  totalPaise: number;
  /** Payments (for shops/apps/categories) or lines (for items) contributing. */
  count: number;
  quantity: number;
  share: number;
};

type Names = {
  items: Record<string, string>;
  categories: Record<string, string>;
  shops: Record<string, string>;
};

function breakdown(
  rows: SpendRow[],
  keyOf: (r: SpendRow) => string | null,
  nameOf: (key: string | null) => string,
  countBy: "payment" | "line",
  total: number,
): BreakdownRow[] {
  const acc = new Map<
    string | null,
    { total: number; ids: Set<string>; lines: number; quantity: number }
  >();
  for (const r of rows) {
    const k = keyOf(r);
    const a = acc.get(k) ?? { total: 0, ids: new Set<string>(), lines: 0, quantity: 0 };
    a.total += r.amountPaise;
    a.ids.add(r.transactionId);
    a.lines += 1;
    a.quantity += Number(r.quantity) || 1;
    acc.set(k, a);
  }
  return [...acc.entries()]
    .map(([id, a]) => ({
      id,
      name: nameOf(id),
      totalPaise: a.total,
      count: countBy === "payment" ? a.ids.size : a.lines,
      quantity: a.quantity,
      share: total ? a.total / total : 0,
    }))
    .sort((x, y) => y.totalPaise - x.totalPaise || x.name.localeCompare(y.name));
}

/** Totals and breakdowns for a period. All sums are integer paise. */
export function summarize(rows: SpendRow[], names: Names) {
  const totalPaise = rows.reduce((s, r) => s + r.amountPaise, 0);
  const byItem = breakdown(
    rows,
    (r) => r.itemId,
    (k) => (k ? (names.items[k] ?? "Unknown item") : "No items yet"),
    "line",
    totalPaise,
  );
  return {
    totalPaise,
    paymentCount: new Set(rows.map((r) => r.transactionId)).size,
    byItem,
    byCategory: breakdown(
      rows,
      (r) => r.categoryId,
      (k) => (k ? (names.categories[k] ?? "Other") : "Uncategorised"),
      "payment",
      totalPaise,
    ),
    byShop: breakdown(
      rows,
      (r) => r.shopId,
      (k) => (k ? (names.shops[k] ?? "Unknown shop") : "No shop"),
      "payment",
      totalPaise,
    ),
    byApp: breakdown(
      rows,
      (r) => r.upiApp,
      (k) => k ?? "Unknown",
      "payment",
      totalPaise,
    ),
    topItems: byItem.filter((r) => r.id).slice(0, 5),
  };
}

export type Summary = ReturnType<typeof summarize>;

export function compareMonths(currentPaise: number, previousPaise: number) {
  const diffPaise = currentPaise - previousPaise;
  return {
    diffPaise,
    percent: previousPaise ? Math.round((diffPaise / previousPaise) * 100) : null,
  };
}
