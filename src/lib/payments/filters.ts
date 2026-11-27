import { UPI_APPS } from "@/lib/onboarding/onboarding";
import type { Payment } from "./types";

export type Filters = { q?: string; app?: string; shop?: string; category?: string; item?: string };

const KEYS = ["q", "app", "shop", "category", "item"] as const;
const APP_VALUES = new Set<string>(UPI_APPS.map((a) => a.value));

/** Reads filters from the URL, dropping unknown keys and invalid UPI apps. */
export function parseFilters(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
) {
  const get = (k: string) => {
    const v = params instanceof URLSearchParams ? params.get(k) : params[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const f: Filters = {};
  for (const k of KEYS) {
    const v = get(k);
    if (!v) continue;
    if (k === "app" && !APP_VALUES.has(v)) continue;
    f[k] = v.slice(0, 100);
  }
  return f;
}

export function filtersToQuery(f: Filters) {
  const p = new URLSearchParams();
  for (const k of KEYS) if (f[k]) p.set(k, f[k]!);
  return p.toString();
}

export const hasFilters = (f: Filters) => KEYS.some((k) => Boolean(f[k]));

export function applyFilters(payments: Payment[], f: Filters) {
  const q = f.q?.toLowerCase();
  return payments.filter((p) => {
    if (f.app && p.upiApp !== f.app) return false;
    if (f.shop && p.shop?.id !== f.shop) return false;
    if (f.category && !p.lines.some((l) => l.categoryId === f.category)) return false;
    if (f.item && !p.lines.some((l) => l.itemId === f.item)) return false;
    if (q) {
      const haystack = [p.shop?.name, p.note, ...p.lines.map((l) => l.itemName)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
