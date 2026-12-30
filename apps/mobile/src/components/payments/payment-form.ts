import { parseRupees } from "@/lib/money";
import { splitEvenly, splitStatus } from "@/lib/split";
import type { LineInput, LineRow, PaymentInput } from "@/db/repo";

/**
 * Pure state helpers for the quick add / edit form, kept out of the component so they're tested
 * without rendering. Item keys are "id:<n>" for existing items and "new:<name>" for typed ones.
 */
export type FormItem = { key: string; label: string };

export const keyForItem = (id: number) => `id:${id}`;
export const keyForNew = (name: string) => `new:${name.trim().replace(/\s+/g, " ")}`;
export const keyForUnlinked = (id: number) => `unlinked:${id}`;

const paiseToInput = (paise: number) => (paise / 100).toFixed(2).replace(/\.00$/, "");

/** Hydrates editing lines into unique form keys, preserving unlinked (`itemId === null`) and merged duplicate lines. */
export function hydrateEditingLines(
  lines: LineRow[],
  discountPaise = 0,
): {
  selected: string[];
  splitText: Record<string, string>;
  qtyByKey: Record<string, number>;
  newItems: string[];
  unlinkedKeys: string[];
} {
  const selected: string[] = [];
  const amounts = new Map<string, number>();
  const qtys = new Map<string, number>();
  const newItems: string[] = [];
  const unlinkedKeys: string[] = [];

  for (const l of lines) {
    let key: string;
    if (l.itemId) {
      key = keyForItem(l.itemId);
    } else if (l.itemName?.trim()) {
      key = keyForNew(l.itemName.trim());
      const label = l.itemName.trim();
      if (!newItems.some((n) => n.toLowerCase() === label.toLowerCase())) newItems.push(label);
    } else {
      key = keyForUnlinked(l.id);
      unlinkedKeys.push(key);
    }
    if (!amounts.has(key)) selected.push(key);
    amounts.set(key, (amounts.get(key) ?? 0) + l.amountPaise);
    qtys.set(key, (qtys.get(key) ?? 0) + Math.max(1, Math.round(l.qty)));
  }

  const needsExplicitAmounts = selected.length > 1 || (selected.length === 1 && discountPaise > 0);
  const splitText = needsExplicitAmounts
    ? Object.fromEntries(selected.map((k) => [k, paiseToInput(amounts.get(k) ?? 0)]))
    : {};
  const qtyByKey = Object.fromEntries(selected.map((k) => [k, qtys.get(k) ?? 1]));
  return { selected, splitText, qtyByKey, newItems, unlinkedKeys };
}

/** Even split whenever the total or the chosen items change; 0–1 items with no discount need no split. */
export function evenSplit(totalPaise: number | null, keys: string[], discountPaise = 0): Record<string, string> {
  if (!totalPaise || (keys.length < 2 && discountPaise <= 0)) return {};
  const parts = splitEvenly(totalPaise + discountPaise, keys.length);
  return Object.fromEntries(keys.map((k, i) => [k, paiseToInput(parts[i])]));
}

/**
 * Updates `splitText` when selected items change while preserving existing custom split amounts.
 * Remaining unallocated amount is split evenly across newly added items.
 */
export function updateSplitForSelection(
  totalPaise: number | null,
  prevSelected: string[],
  nextSelected: string[],
  prevSplit: Record<string, string>,
  discountPaise = 0,
): Record<string, string> {
  if (!totalPaise || (nextSelected.length < 2 && discountPaise <= 0)) return {};
  if (prevSelected.length === 0 || (prevSelected.length === 1 && discountPaise <= 0)) {
    return evenSplit(totalPaise, nextSelected, discountPaise);
  }
  const kept = nextSelected.filter((k) => prevSelected.includes(k));
  const added = nextSelected.filter((k) => !prevSelected.includes(k));
  const hasKeptValues = kept.some((k) => (prevSplit[k] ?? "").trim().length > 0);
  if (!hasKeptValues) {
    return evenSplit(totalPaise, nextSelected, discountPaise);
  }
  const next: Record<string, string> = {};
  let keptSum = 0;
  for (const k of kept) {
    const val = prevSplit[k] ?? "";
    next[k] = val;
    keptSum += parseRupees(val) ?? 0;
  }
  if (added.length > 0) {
    const remaining = Math.max(0, totalPaise + discountPaise - keptSum);
    if (remaining > 0) {
      const parts = splitEvenly(remaining, added.length);
      added.forEach((k, i) => {
        next[k] = paiseToInput(parts[i]);
      });
    } else {
      added.forEach((k) => {
        next[k] = "";
      });
    }
  }
  return next;
}

export function formStatus(
  amountText: string,
  selected: string[],
  splitText: Record<string, string>,
  discountPaise = 0,
) {
  const total = parseRupees(amountText);
  if (!total || (selected.length < 2 && discountPaise <= 0) || !selected.length) return null;
  return splitStatus(
    total + discountPaise,
    selected.map((k) => parseRupees(splitText[k] ?? "")),
  );
}

/** Builds the repository input, or returns a message saying what's missing. */
export function buildInput(form: {
  amountText: string;
  shopName: string;
  upiApp: string;
  note: string;
  occurredAt?: number;
  discountPaise?: number;
  selected: string[];
  splitText: Record<string, string>;
  qtyByKey?: Record<string, number>;
  unlinkedKeys?: string[];
}): { ok: true; input: PaymentInput } | { ok: false; error: string } {
  const total = parseRupees(form.amountText);
  if (!total) return { ok: false, error: "Enter the amount" };
  if (!form.shopName.trim()) return { ok: false, error: "Add the shop or person you paid" };
  const discountPaise = Math.max(0, Math.round(form.discountPaise ?? 0));
  const targetSum = total + discountPaise;
  const lines: LineInput[] = [];
  for (const key of form.selected) {
    const amountPaise = form.selected.length === 1 && discountPaise === 0 ? targetSum : parseRupees(form.splitText[key] ?? "");
    if (!amountPaise) return { ok: false, error: "Give every item an amount" };
    const rawQty = form.qtyByKey?.[key];
    const qty = rawQty !== undefined ? Math.max(1, Math.round(rawQty)) : undefined;
    if (form.unlinkedKeys?.includes(key)) lines.push({ unlinked: true, amountPaise, qty });
    else if (key.startsWith("id:")) lines.push({ itemId: Number(key.slice(3)), amountPaise, qty });
    else lines.push({ itemName: key.slice(4), amountPaise, qty });
  }
  const status = formStatus(form.amountText, form.selected, form.splitText, discountPaise);
  if (status && status.state !== "ok") return { ok: false, error: "Item amounts must add up to the total" };
  return {
    ok: true,
    input: {
      amountPaise: total,
      discountPaise: lines.length > 0 ? discountPaise : 0,
      shopName: form.shopName,
      upiApp: form.upiApp,
      note: form.note,
      occurredAt: form.occurredAt,
      lines,
    },
  };
}

/** For logging a payment you forgot: the same clock time, `days` days earlier. */
export const daysAgo = (now: number, days: number) => now - days * 86_400_000;
