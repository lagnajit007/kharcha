import { parseRupees } from "@/lib/money";
import { splitEvenly, splitStatus } from "@/lib/split";
import type { LineInput, PaymentInput } from "@/db/repo";

/**
 * Pure state helpers for the quick add / edit form, kept out of the component so they're tested
 * without rendering. Item keys are "id:<n>" for existing items and "new:<name>" for typed ones.
 */
export type FormItem = { key: string; label: string };

export const keyForItem = (id: number) => `id:${id}`;
export const keyForNew = (name: string) => `new:${name.trim().replace(/\s+/g, " ")}`;

/** Even split whenever the total or the chosen items change; 0–1 items need no split. */
export function evenSplit(totalPaise: number | null, keys: string[]): Record<string, string> {
  if (!totalPaise || keys.length < 2) return {};
  const parts = splitEvenly(totalPaise, keys.length);
  return Object.fromEntries(keys.map((k, i) => [k, (parts[i] / 100).toFixed(2).replace(/\.00$/, "")]));
}

export function formStatus(amountText: string, selected: string[], splitText: Record<string, string>) {
  const total = parseRupees(amountText);
  if (!total || selected.length < 2) return null;
  return splitStatus(
    total,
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
  selected: string[];
  splitText: Record<string, string>;
  qtyByKey?: Record<string, number>;
}): { ok: true; input: PaymentInput } | { ok: false; error: string } {
  const total = parseRupees(form.amountText);
  if (!total) return { ok: false, error: "Enter the amount" };
  if (!form.shopName.trim()) return { ok: false, error: "Add the shop or person you paid" };
  const lines: LineInput[] = [];
  for (const key of form.selected) {
    const amountPaise = form.selected.length === 1 ? total : parseRupees(form.splitText[key] ?? "");
    if (!amountPaise) return { ok: false, error: "Give every item an amount" };
    const rawQty = form.qtyByKey?.[key];
    const qty = rawQty !== undefined ? Math.max(1, Math.round(rawQty)) : undefined;
    lines.push(
      key.startsWith("id:")
        ? { itemId: Number(key.slice(3)), amountPaise, qty }
        : { itemName: key.slice(4), amountPaise, qty },
    );
  }
  const status = formStatus(form.amountText, form.selected, form.splitText);
  if (status && status.state !== "ok") return { ok: false, error: "Item amounts must add up to the total" };
  return {
    ok: true,
    input: {
      amountPaise: total,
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
