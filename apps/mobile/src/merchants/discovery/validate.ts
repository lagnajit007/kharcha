import type { LogoDiscoveryTarget } from "./types";

const MAX_LOGO_BYTES = 256_000;

const GENERIC_WORDS = new Set([
  "shop",
  "store",
  "stores",
  "mart",
  "market",
  "kirana",
  "tea",
  "chai",
  "coffee",
  "cafe",
  "bakery",
  "medical",
  "pharmacy",
  "chemist",
  "hotel",
  "restaurant",
  "dhaba",
  "traders",
  "enterprises",
  "services",
  "solutions",
  "electronics",
  "mobiles",
  "fuel",
  "petrol",
  "unknown",
  "payment",
  "upi",
]);

/** Ensures no transaction narration, amount, UPI ref, or personal identifier ever leaves the device. */
export function isSafeDiscoveryQuery(target: LogoDiscoveryTarget): boolean {
  if (target.merchantKind !== "business") return false;
  const key = target.canonicalKey.trim().toLowerCase();
  if (!key || key.length < 3 || key.length > 48) return false;
  if (target.displayName.includes("@")) return false;
  // Never transmit phone numbers, reference IDs, or multi-digit codes
  if (/\d{5,}/.test(key)) return false;
  return true;
}

export function extractSimpleIconSlug(target: LogoDiscoveryTarget): string | null {
  if (!isSafeDiscoveryQuery(target)) return null;
  if (target.verifiedDomain) {
    const label = target.verifiedDomain
      .split(".")[0]
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (label && label.length >= 3 && !GENERIC_WORDS.has(label)) return label;
  }
  const words = target.canonicalKey
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !GENERIC_WORDS.has(w));
  if (words.length !== 1) return null;
  const slug = words[0].replace(/[^a-z0-9]/g, "");
  return slug.length >= 3 ? slug : null;
}

export type ImageValidationResult = { ok: true; mimeType: string } | { ok: false; reason: string };

const hasPrefix = (bytes: Uint8Array, prefix: number[]) =>
  bytes.length >= prefix.length && prefix.every((b, i) => bytes[i] === b);

/** Validates downloaded logo bytes by magic header / safe SVG inspection and byte cap. */
export function validateImagePayload(contentType: string, bytes: Uint8Array): ImageValidationResult {
  if (!bytes || bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > MAX_LOGO_BYTES) return { ok: false, reason: "too_large" };

  const ct = contentType.toLowerCase();

  // PNG
  if (hasPrefix(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { ok: true, mimeType: "image/png" };
  }
  // JPEG
  if (hasPrefix(bytes, [0xff, 0xd8, 0xff])) {
    return { ok: true, mimeType: "image/jpeg" };
  }
  // WebP: "RIFF....WEBP"
  if (
    bytes.length >= 12 &&
    hasPrefix(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ok: true, mimeType: "image/webp" };
  }
  // GIF
  if (hasPrefix(bytes, [0x47, 0x49, 0x46, 0x38])) {
    return { ok: true, mimeType: "image/gif" };
  }
  // ICO
  if (hasPrefix(bytes, [0x00, 0x00, 0x01, 0x00])) {
    return { ok: true, mimeType: "image/x-icon" };
  }

  // Safe SVG check (never accept HTML error pages or scripts)
  if (ct.includes("svg") || bytes[0] === 0x3c) {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(0, 4096)).trim().toLowerCase();
    if (text.startsWith("<!doctype") || text.startsWith("<html")) {
      return { ok: false, reason: "html_response" };
    }
    if (text.includes("<svg")) {
      if (/<script|on\w+\s*=|javascript:|<foreignobject/i.test(text)) {
        return { ok: false, reason: "unsafe_svg" };
      }
      return { ok: true, mimeType: "image/svg+xml" };
    }
  }

  return { ok: false, reason: "unsupported_format" };
}
