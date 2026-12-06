/**
 * On-device parser for shared/pasted order receipts & UPI confirmations (PRD D1–D4).
 * Pure TypeScript, zero network dependency. Preserves extracted amounts verbatim and never
 * silently rescales item prices; reports subtotal, fees, discounts, grand total, and discrepancy.
 */

export type ReceiptLine = {
  name: string;
  qty: number;
  amountPaise: number;
  isFee?: boolean;
};

export type ParsedReceipt = {
  shopName: string | null;
  upiRef: string | null;
  /** Itemized product lines (verbatim amounts in paise). */
  lines: ReceiptLine[];
  /** Delivery/handling/tip/tax fee lines (verbatim amounts in paise). */
  feeLines: ReceiptLine[];
  /** Extracted subtotal line if present, else null. */
  statedSubtotalPaise: number | null;
  /** Sum of extracted product lines (`lines`). */
  itemsSubtotalPaise: number;
  /** Sum of `feeLines`. */
  feesPaise: number;
  /** Sum of extracted discount/coupon lines (positive paise). */
  discountPaise: number;
  /** Explicit grand total / paid amount if found, else calculated net when lines exist. */
  grandTotalPaise: number | null;
  /** Whether grandTotalPaise came from an explicit total line vs computed fallback. */
  hasExplicitTotal: boolean;
  /** `grandTotalPaise - (itemsSubtotalPaise + feesPaise - discountPaise)` when explicit total & breakdown exist. */
  discrepancyPaise: number;
};

const BRANDS: [RegExp, string][] = [
  [/\bzepto\b/i, "Zepto"],
  [/\bblinkit\b/i, "Blinkit"],
  [/\binstamart\b/i, "Swiggy Instamart"],
  [/\bswiggy\b/i, "Swiggy"],
  [/\bzomato\b/i, "Zomato"],
  [/\bbigbasket\b/i, "BigBasket"],
  [/\bdmart\b/i, "DMart"],
  [/\bamazon\b/i, "Amazon"],
  [/\bflipkart\b/i, "Flipkart"],
];

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

/** Converts Devanagari numerals (०-९) to ASCII 0-9 before numeric extraction. */
export function normalizeReceiptDigits(input: string): string {
  return input.replace(/[०-९]/g, (ch) => String(DEVANAGARI_DIGITS.indexOf(ch)));
}

function toPaise(raw: string): number | null {
  const n = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0 || n > 10_00_000) return null;
  return Math.round(n * 100);
}

const SKIP_LINE =
  /^(?:order\s*(?:id|no|#)|date|time|paid\s*via|payment\s*(?:method|mode)|upi\s*ref|utr|rrn|invoice|saving|mrp|gstin|fssai)\b/i;
const SUBTOTAL_LINE = /\b(?:item\s*total|sub\s*total|subtotal|items\s*total)\b/i;
const TOTAL_LINE =
  /(?:\b(?:grand\s*total|to\s*pay|total\s*paid|order\s*total|bill\s*total|amount\s*paid|net\s*payable|total)\b|कुल|भुगतान)/i;
const DISCOUNT_LINE = /(?:\b(?:discount|coupon|promo|cashback|free\s*cash|credits?|offer|saved)\b|छूट)/i;
const FEE_LINE =
  /(?:\b(?:delivery\s*(?:fee|charge|partner)?|handling\s*(?:fee|charge)|platform\s*fee|packing\s*charge|small\s*cart\s*fee|rain\s*fee|surge|gst|taxes?|cgst|sgst|tip)\b|डिलीवरी\s*शुल्क|शुल्क)/i;

function normalizeItemLabel(raw: string): string {
  const clean = raw
    .replace(/^[\s•*\-]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(?:delivery\s*(?:fee|charge|partner)?|डिलीवरी\s*शुल्क)/i.test(clean)) return "Delivery fee";
  if (/^(?:handling\s*(?:fee|charge)|platform\s*fee|packing\s*charge|small\s*cart\s*fee|rain\s*fee|surge)/i.test(clean))
    return "Delivery fee";
  if (/^tip\b/i.test(clean)) return "Tip";
  return clean.slice(0, 60);
}

function addMergedLine(target: ReceiptLine[], line: ReceiptLine) {
  const prev = target.find((l) => l.name.toLowerCase() === line.name.toLowerCase() && !!l.isFee === !!line.isFee);
  if (prev) {
    prev.qty += line.qty;
    prev.amountPaise += line.amountPaise;
  } else {
    target.push(line);
  }
}

export function parseReceiptText(rawInput: string): ParsedReceipt {
  const text = normalizeReceiptDigits(rawInput);
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let shopName: string | null = null;
  for (const [re, brand] of BRANDS) {
    if (re.test(text)) {
      shopName = brand;
      break;
    }
  }
  if (!shopName) {
    const toMatch = text.match(/(?:paid\s+to|sent\s+to|to)\s+([A-Za-z][A-Za-z0-9 &'.-]{2,40})/i);
    if (toMatch) shopName = toMatch[1].trim();
  }

  const refMatch = text.match(/(?:utr|upi\s*ref(?:erence)?|txn\s*id|ref(?:no)?)[.:\s#-]*(\d{12})/i);
  const upiRef = refMatch ? refMatch[1] : null;

  let statedSubtotalPaise: number | null = null;
  let explicitTotalPaise: number | null = null;
  let discountPaise = 0;
  const lines: ReceiptLine[] = [];
  const feeLines: ReceiptLine[] = [];

  for (const line of rawLines) {
    const amtMatches = [...line.matchAll(/(?:₹|rs\.?|inr|रुपये|रु\.?)\s*([\d,]+(?:\.\d{1,2})?)/gi)];
    const lastAmt = amtMatches.length ? toPaise(amtMatches[amtMatches.length - 1][1]) : null;

    if (DISCOUNT_LINE.test(line)) {
      if (lastAmt) discountPaise += lastAmt;
      continue;
    }
    if (SUBTOTAL_LINE.test(line)) {
      if (lastAmt) statedSubtotalPaise = lastAmt;
      continue;
    }
    if (TOTAL_LINE.test(line)) {
      if (lastAmt) explicitTotalPaise = lastAmt;
      continue;
    }
    if (SKIP_LINE.test(line) || !lastAmt) continue;

    const beforePrice = line
      .slice(0, amtMatches[amtMatches.length - 1].index)
      .replace(/[-–:|]+$/, "")
      .trim();
    if (!beforePrice || beforePrice.length < 2) continue;

    let qty = 1;
    let namePart = beforePrice;
    const prefixQty = namePart.match(/^(\d{1,2})\s*[x×*]\s+(.+)$/i);
    const suffixQty = namePart.match(/^(.+?)\s+[x×*]\s*(\d{1,2})$/i);
    if (prefixQty) {
      qty = Math.max(1, Number(prefixQty[1]));
      namePart = prefixQty[2];
    } else if (suffixQty) {
      namePart = suffixQty[1];
      qty = Math.max(1, Number(suffixQty[2]));
    }

    const isFee = FEE_LINE.test(namePart);
    const name = normalizeItemLabel(namePart);
    if (name.length < 2) continue;

    if (isFee) {
      addMergedLine(feeLines, { name, qty, amountPaise: lastAmt, isFee: true });
    } else {
      addMergedLine(lines, { name, qty, amountPaise: lastAmt, isFee: false });
    }
  }

  const itemsSubtotalPaise = lines.reduce((s, l) => s + l.amountPaise, 0);
  const feesPaise = feeLines.reduce((s, l) => s + l.amountPaise, 0);
  const netCalculated = Math.max(0, itemsSubtotalPaise + feesPaise - discountPaise);

  const hasExplicitTotal = explicitTotalPaise !== null;
  const grandTotalPaise = explicitTotalPaise ?? (netCalculated > 0 ? netCalculated : null);
  const hasBreakdown = lines.length > 0 || feeLines.length > 0;
  const discrepancyPaise =
    hasExplicitTotal && grandTotalPaise !== null && hasBreakdown ? grandTotalPaise - netCalculated : 0;

  return {
    shopName,
    upiRef,
    lines,
    feeLines,
    statedSubtotalPaise,
    itemsSubtotalPaise,
    feesPaise,
    discountPaise,
    grandTotalPaise,
    hasExplicitTotal,
    discrepancyPaise,
  };
}
