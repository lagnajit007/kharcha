/**
 * Merchant presentation (DESIGN_RULES §9): what the avatar shows, worked out from the resolved shop,
 * never inside the component. No logos yet: Kharcha makes no network calls, so every merchant gets a
 * generated initials avatar. The same shop always gets the same tone.
 */

/** Tinted fills from DESIGN.md §2.4; initials stay in text colour for contrast. Literal classes for Tailwind. */
const TONES = [
  "bg-cat-food/25",
  "bg-cat-travel/25",
  "bg-cat-groceries/25",
  "bg-cat-shopping/25",
  "bg-cat-habits/25",
  "bg-cat-bills/25",
  "bg-cat-other/25",
] as const;

export type MerchantAvatarData = { initials: string; tone: (typeof TONES)[number] | "bg-surface-muted"; label: string };

/** Stable 32-bit FNV-1a hash, so a merchant's tone never changes between runs. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function merchantAvatar(shopId: number | null, name: string | null): MerchantAvatarData {
  const clean = (name ?? "")
    .replace(/@.*$/, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim();
  if (!clean) return { initials: "?", tone: "bg-surface-muted", label: "Unknown payee" };
  const words = clean.split(/\s+/);
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
  const key = shopId !== null ? `id:${shopId}` : clean.toLowerCase();
  return { initials, tone: TONES[hash(key) % TONES.length], label: name ?? clean };
}
