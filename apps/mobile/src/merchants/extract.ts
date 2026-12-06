import type { ExtractedMerchant } from "./types";

const UPI_REGEX = /\b([\w.-]{2,})@([a-z][a-z0-9]{1,15})\b/i;
const DOMAIN_REGEX = /\b([a-z0-9][a-z0-9-]{1,62}\.(?:com|in|co\.in|org|net|io|club|bike|app|shop|store))\b/i;
const REF_REGEX = /\b(?:ref(?:no|erence)?\.?\s*(?:no)?\s*[:#-]?\s*|utr\s*[:#-]?\s*|rrn\s*[:#-]?\s*)(\d{9,16})\b/i;
const BARE_UTR_REGEX = /\b(\d{12})\b/;

const CATEGORY_PATTERNS: [string, RegExp][] = [
  [
    "Food & drinks",
    /\b(chai|tea|coffee|cafe|bakery|kitchen|restaurant|biryani|pizza|burger|dhaba|canteen|sweet|snacks|food|swiggy|zomato|starbucks|dominos)\b/i,
  ],
  [
    "Groceries",
    /\b(kirana|mart|supermarket|grocery|groceries|provision|dairy|milk|vegetables|fruits|blinkit|zepto|bigbasket|dmart)\b/i,
  ],
  [
    "Transport",
    /\b(metro|auto|cab|taxi|bus|rail|irctc|petrol|diesel|fuel|hpcl|bpcl|iocl|indian oil|shell|parking|fastag|toll|uber|ola|rapido|makemytrip)\b/i,
  ],
  [
    "Health",
    /\b(pharmacy|chemist|medical|hospital|clinic|diagnostic|pathology|apollo|1mg|pharmeasy|medplus|dental)\b/i,
  ],
  [
    "Bills & recharge",
    /\b(recharge|broadband|fiber|electricity|bescom|msedcl|tata power|water bill|gas|indane|bharatgas|airtel|jio|vodafone|vi)\b/i,
  ],
  ["Entertainment", /\b(cinema|pvr|inox|movie|bookmyshow|netflix|spotify|youtube|gaming)\b/i],
  [
    "Shopping",
    /\b(amazon|flipkart|myntra|nykaa|ajio|meesho|lenskart|decathlon|snapmint|apparel|fashion|electronics|croma|reliance digital)\b/i,
  ],
];

const LEADING_NOISE =
  /^(?:(?:UPI|IMPS|NEFT|RTGS|POS|ECOM|ATM|VPA|TRF|TRANSFER|PAID|PAYMENT|PURCHASE|DEBIT|CREDIT|CR|DR|TO|FROM|BY|AT|FOR|IN)\b[\s/:*-]*)+/i;
const TRAILING_NOISE = /(?:[\s/:*-]+(?:Ref(?:no|erence)?|UTR|RRN|Avl\s*Bal|Bal|UPI|IMPS|NEFT|POS|Txn).*$)/i;

/**
 * Extracts structured merchant identity fields from raw bank narration / payee text and optional UPI ID.
 * Preserves `originalNarration` without assuming the first token is the merchant name.
 */
export function extractMerchantFields(input: {
  payee?: string | null;
  upiId?: string | null;
  narration?: string | null;
}): ExtractedMerchant {
  const originalNarration = input.narration?.trim() || input.payee?.trim() || null;
  const source = [input.payee, input.narration].filter(Boolean).join(" ").trim();

  // Extract UPI ID
  const upiMatch = (input.upiId ?? source).match(UPI_REGEX);
  const upiId = input.upiId?.trim() || (upiMatch ? upiMatch[0] : null);
  let vpaLocalPart: string | null = null;
  let vpaHandleProvider: string | null = null;
  if (upiId && upiId.includes("@")) {
    const [local, provider] = upiId.split("@");
    vpaLocalPart = local || null;
    vpaHandleProvider = provider?.toLowerCase() || null;
  }

  // Extract reference identifier
  const refMatch = source.match(REF_REGEX) ?? source.match(BARE_UTR_REGEX);
  const referenceId = refMatch ? refMatch[1] : null;

  // Extract candidate domain if explicitly present in narration or payee
  const domainTarget = source.replace(UPI_REGEX, " ");
  const domainMatch = domainTarget.match(DOMAIN_REGEX);
  const candidateDomain = domainMatch ? domainMatch[1].toLowerCase() : null;

  // Extract candidate merchant name without blindly assuming first word is the merchant
  let candidateName: string | null = null;
  const rawPayee = input.payee?.trim() || null;
  const nameSource = rawPayee || source;

  // Handle slash-delimited bank formats in either `payee` or `narration`:
  // e.g. "UPI/P2A/623456789/SNAPMINT", "NIDHI CHOURASIA/UPI/123456", "UPI/P2M/412345678901/SWIGGY/HDFC"
  if (nameSource && /\//.test(nameSource) && /\b(?:UPI|IMPS|NEFT|RTGS|POS)\b/i.test(nameSource)) {
    const segments = nameSource
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    const meaningful = segments.filter(
      (seg) =>
        !/^(?:UPI|P2M|P2A|P2P|IMPS|NEFT|RTGS|POS|ECOM|CR|DR|TRF|VPA|TO|FROM|PAYMENT|TXN)$/i.test(seg) &&
        !/^\d{4,}$/.test(seg) &&
        !/^[A-Z]{2,6}BNK$/i.test(seg) &&
        !/^(?:HDFC|SBI|ICICI|AXIS|KOTAK|YES|YESBANK|PNB|BOB|IDFC|INDUS)$/i.test(seg) &&
        !UPI_REGEX.test(seg),
    );
    if (meaningful.length) {
      candidateName = cleanCandidate(meaningful[0]);
    }
  }

  if (!candidateName && rawPayee && !UPI_REGEX.test(rawPayee)) {
    candidateName = cleanCandidate(rawPayee);
  } else if (!candidateName && source && !UPI_REGEX.test(source.replace(/^(?:VPA|UPI)\s*[:#-]*\s*/i, "").trim())) {
    candidateName = cleanCandidate(source);
  } else if (!candidateName && source) {
    // Strip UPI IDs and prefixes cleanly; if nothing meaningful remains, leave candidateName null so VPA handle resolves
    const cleaned = cleanCandidate(source);
    if (cleaned) candidateName = cleaned;
  }

  const categoryInput = [candidateName, vpaLocalPart, candidateDomain].filter(Boolean).join(" ");
  let inferredCategory: string | null = null;
  for (const [cat, pattern] of CATEGORY_PATTERNS) {
    if (pattern.test(categoryInput)) {
      inferredCategory = cat;
      break;
    }
  }

  return {
    originalNarration,
    candidateName,
    upiId,
    vpaLocalPart,
    vpaHandleProvider,
    referenceId,
    candidateDomain,
    inferredCategory,
  };
}

function cleanCandidate(raw: string): string | null {
  let s = raw
    .replace(UPI_REGEX, " ")
    .replace(/\b(?:\d{2,6})?[X*]{2,}\d{3,6}\b/gi, " ")
    .replace(TRAILING_NOISE, "")
    .replace(LEADING_NOISE, "")
    .replace(/\b\d{9,16}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.,;:*#-]+|[.,;:*#-]+$/g, "")
    .trim();

  if (!s || /^\d+$/.test(s)) return null;
  return s;
}
