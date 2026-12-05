import { matchBundledBrand } from "./bundled";
import type { ExtractedMerchant, MerchantKind, NormalizedMerchant } from "./types";

const LEGAL_SUFFIXES =
  /\b(?:private\s+limited|pvt\.?\s*ltd\.?|limited|ltd\.?|llp|inc\.?|corp\.?|corporation|co\.?|company|technologies|technology|tech|solutions|services|enterprises|enterprise|industries|trading|retail|online|payments|india|global|financi\w*|interne\w*|marketplac\w*)\b/gi;

const LOCATION_OR_STORE_NOISE =
  /(?:#\d+|\bstore\s*\d+|\bbranch\s*\d+|\bblr\b|\bbengaluru\b|\bmumbai\b|\bdelhi\b|\bhyderabad\b|\bchennai\b|\bpune\b|\bkolkata\b|\bgurgaon\b|\bgurugram\b|\bnoida\b)$/i;

const BUSINESS_MARKERS =
  /\b(?:mart|supermarket|store|stores|shop|stall|tapri|kirana|pharmacy|chemist|medical|hospital|clinic|cafe|coffee|tea|bakery|restaurant|hotel|dhaba|kitchen|canteen|foods|food|motors|travels|fuel|petrol|petroleum|diesel|electronics|mobiles|telecom|broadband|fiber|cable|studio|salon|gym|fitness|books|stationery|hardware|jewellers|textiles|garments|traders|associates|agencies|agency|ventures|systems|pvt|ltd|llp|inc|corp|solutions|services|enterprises|technologies|online|payments|retail|market|bazar|bazaar|emporium|centre|center|diagnostics|lab|labs|optics|optical|cinema|multiplex|airways|airlines|railways|logistics|express|courier)\b/i;

// Synthetic and operational labels are not reliable evidence of a person. Keep these
// identities unclassified until a payment identifier or the user provides stronger evidence.
const NON_PERSON_LABEL_MARKERS = /\b(?:qa|test|demo|dummy|sample|sandbox)\b/i;

const AGGREGATOR_HANDLES =
  /^(?:paytmqr|paytm-|bharatpe|phonepemerchant|gpay|rzp|razorpay|cashfree|juspay|pinelabs|payu|easebuzz|mobikwik|freecharge|bajajfin|amazonpay|q\d+|yespay|vyapar|okbiz)/i;

const GENERIC_PSP_DOMAINS = new Set([
  "okaxis",
  "okicici",
  "oksbi",
  "okhdfcbank",
  "ybl",
  "ibl",
  "axl",
  "paytm",
  "upi",
  "icici",
  "hdfcbank",
  "sbi",
  "apl",
  "rapl",
  "ikwik",
  "barodampay",
  "kotak",
  "indus",
  "federal",
  "pingpay",
  "waaxis",
  "wahdfcbank",
  "waicici",
  "wasbi",
  "fbl",
  "fbpe",
  "ptyes",
  "ptaxis",
  "pthdfc",
  "ptsbi",
]);

/** Title-cases raw bank strings ("RAVI MEHTA", "Nidhi chaurasiya" -> "Nidhi Chaurasiya") while preserving camelCase. */
export function formatDisplayName(raw: string): string {
  const trimmed = raw.replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  if (trimmed.includes("@")) return trimmed;
  return trimmed
    .split(" ")
    .map((word) => {
      const hasUpper = /[A-Z]/.test(word);
      const hasLower = /[a-z]/.test(word);
      // Keep intentional mixed camelCase like MakeMyTrip, PhonePe, McDonald's, YouTube
      if (hasUpper && hasLower && !/^[A-Z][a-z'’.-]*$/.test(word)) return word;
      return word.toLowerCase().replace(/(^|[.&'-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
    })
    .join(" ");
}

/**
 * Extracts a meaningful brand slug from a UPI local part when it is not a phone number,
 * random QR ID, or payment aggregator prefix.
 */
export function extractVpaBrandSlug(vpaLocalPart: string | null): string | null {
  if (!vpaLocalPart) return null;
  const clean = vpaLocalPart.toLowerCase().trim();
  if (!clean) return null;
  // Ignore phone numbers or purely numeric/hex/QR strings
  if (/^\+?\d{6,}$/.test(clean)) return null;
  if (AGGREGATOR_HANDLES.test(clean)) return null;
  // Ignore things like "john.doe1994" or "user123456"
  if (/\d{5,}$/.test(clean)) return null;

  const first = clean.split(/[._-]/)[0]?.replace(/\d+$/g, "") ?? "";
  if (first.length < 3 || first.length > 24) return null;
  if (/^(?:pay|upi|merchant|shop|store|user|admin|billing|order|payments)$/.test(first)) return null;
  return first;
}

/** Normalizes a merchant name into a deterministic canonical key and token list. */
export function canonicalizeName(raw: string): { key: string; tokens: string[]; hadLegalSuffix: boolean } {
  const withoutLegal = raw.replace(LEGAL_SUFFIXES, (m) => (m ? " " : " "));
  const hadLegalSuffix = withoutLegal !== raw;
  const cleaned = withoutLegal
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}\s.&-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(LOCATION_OR_STORE_NOISE, "")
    .replace(/[.&-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  const tokens = cleaned
    .split(/[\s.&-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  return {
    key: tokens.join(" "),
    tokens,
    hadLegalSuffix,
  };
}

/** Classifies whether a merchant looks like a business, an individual person, or unknown. */
export function classifyMerchantKind(
  rawName: string | null,
  hadLegalSuffix: boolean,
  vpaBrandSlug: string | null,
  candidateDomain: string | null,
  bundledMatched: boolean,
  upiId: string | null,
): MerchantKind {
  if (bundledMatched || candidateDomain || hadLegalSuffix) return "business";
  if (rawName && BUSINESS_MARKERS.test(rawName)) return "business";
  if (upiId) {
    const [local, provider] = upiId.toLowerCase().split("@");
    if (local && /^\d{10}$/.test(local)) return "individual";
    if (provider && GENERIC_PSP_DOMAINS.has(provider) && rawName) {
      const words = rawName.trim().split(/\s+/);
      if (words.length >= 2 && words.length <= 3 && words.every((w) => /^[A-Za-z.]{2,}$/.test(w))) {
        return "individual";
      }
    }
  }
  if (vpaBrandSlug) return "business";
  if (rawName && NON_PERSON_LABEL_MARKERS.test(rawName)) return "unknown";
  if (rawName) {
    const words = rawName.trim().split(/\s+/);
    if (words.length >= 2 && words.length <= 3 && words.every((w) => /^[A-Za-z.]{2,}$/.test(w))) {
      return "individual";
    }
  }
  return "unknown";
}

export function normalizeMerchant(extracted: ExtractedMerchant): NormalizedMerchant {
  const rawSlug = extractVpaBrandSlug(extracted.vpaLocalPart);
  const baseName = extracted.candidateName ?? rawSlug ?? extracted.upiId ?? "Unknown payee";
  const { key, tokens, hadLegalSuffix } = canonicalizeName(baseName);
  const bundled = matchBundledBrand(key, rawSlug);

  const merchantKind = classifyMerchantKind(
    extracted.candidateName,
    hadLegalSuffix,
    rawSlug,
    extracted.candidateDomain,
    !!bundled,
    extracted.upiId,
  );
  const vpaBrandSlug = merchantKind === "business" ? rawSlug : null;

  const displayName = bundled
    ? bundled.displayName
    : extracted.candidateName
      ? formatDisplayName(extracted.candidateName)
      : vpaBrandSlug
        ? formatDisplayName(vpaBrandSlug)
        : (extracted.upiId ?? "Unknown payee");

  const canonicalKey = bundled?.key ?? (key || (extracted.upiId?.toLowerCase() ?? "unknown"));
  const candidateDomain = extracted.candidateDomain ?? bundled?.domain ?? null;
  const inferredCategory = bundled?.category ?? extracted.inferredCategory;

  let confidence = 0.45;
  if (bundled) confidence = 0.96;
  else if (candidateDomain || vpaBrandSlug) confidence = 0.85;
  else if (extracted.candidateName && extracted.upiId) confidence = 0.8;
  else if (extracted.candidateName) confidence = 0.7;

  return {
    canonicalKey,
    displayName,
    tokens,
    merchantKind,
    vpaBrandSlug,
    candidateDomain,
    bundledKey: bundled?.key ?? null,
    inferredCategory,
    confidence,
  };
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[b.length];
}

/**
 * High-confidence fuzzy similarity guard (§3): prevents merging two distinct businesses or
 * two different individuals just because names look similar.
 */
export function isHighConfidenceFuzzyMatch(
  a: { canonicalKey: string; tokens: string[]; merchantKind: MerchantKind },
  b: { canonicalKey: string; tokens: string[]; merchantKind: MerchantKind },
): boolean {
  if (!a.canonicalKey || !b.canonicalKey) return false;
  if (a.canonicalKey === b.canonicalKey) return true;
  // Never fuzzy-merge two individuals (e.g. "Rahul Sharma" vs "Rahul Verma" or typo)
  if (a.merchantKind === "individual" || b.merchantKind === "individual") return false;

  if (a.tokens.length >= 2 && b.tokens.length >= 2) {
    const setA = new Set(a.tokens);
    const setB = new Set(b.tokens);
    let shared = 0;
    for (const t of setA) if (setB.has(t)) shared++;
    const union = new Set([...setA, ...setB]).size;
    // Require at least 2 shared tokens and high overlap (>= 0.8) so "Star Mobiles" never merges with "Star Bakery"
    if (shared >= 2 && shared / union >= 0.8) return true;
    // Or same token count where all-but-one tokens match and the remaining long token (>= 6 chars) has edit distance 1
    if (a.tokens.length === b.tokens.length && shared === a.tokens.length - 1) {
      const diffA = a.tokens.filter((t) => !setB.has(t));
      const diffB = b.tokens.filter((t) => !setA.has(t));
      if (diffA.length === 1 && diffB.length === 1 && diffA[0].length >= 6 && diffB[0].length >= 6) {
        return levenshtein(diffA[0], diffB[0]) === 1;
      }
    }
    return false;
  }

  // Single-token typo tolerance only for longer business names (>= 6 chars), distance == 1
  if (a.tokens.length === 1 && b.tokens.length === 1) {
    const ta = a.tokens[0];
    const tb = b.tokens[0];
    if (ta.length >= 6 && tb.length >= 6 && levenshtein(ta, tb) === 1) return true;
  }

  return false;
}
