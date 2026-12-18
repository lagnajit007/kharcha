/**
 * On-device parser for shared/pasted order receipts & UPI confirmations (PRD D1–D4).
 * Pure TypeScript, zero network dependency. Preserves extracted amounts verbatim in integer paise
 * and never silently rescales item prices; reports subtotal, fees, tips, discounts, refunds,
 * grand total, and discrepancy using versioned templates.
 */

export const RECEIPT_PARSER_VERSION = 2;

export type ReceiptTemplateId = "zepto" | "blinkit" | "instamart" | "swiggy" | "zomato" | "generic";
export type ReceiptFeeKind = "delivery_handling" | "tax" | "tip";

export type ReceiptLine = {
  name: string;
  qty: number;
  amountPaise: number;
  isFee?: boolean;
};

export type ParsedReceipt = {
  templateId: ReceiptTemplateId;
  templateVersion: string;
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
  /** Sum of delivery, handling, platform, packaging, small-cart, rain, and surge fees. */
  deliveryHandlingPaise: number;
  /** Sum of GST / tax fee lines. */
  taxPaise: number;
  /** Sum of delivery partner tip lines. */
  tipPaise: number;
  /** Sum of all `feeLines` (`deliveryHandlingPaise + taxPaise + tipPaise`). */
  feesPaise: number;
  /** Sum of extracted discount/coupon lines (positive paise). */
  discountPaise: number;
  /** Sum of extracted refund/adjustment lines (positive paise). */
  refundPaise: number;
  /** Explicit grand total / paid amount if found, else calculated net when lines exist. */
  grandTotalPaise: number | null;
  /** Whether grandTotalPaise came from an explicit total line vs computed fallback. */
  hasExplicitTotal: boolean;
  /** `grandTotalPaise - (itemsSubtotalPaise + feesPaise - discountPaise - refundPaise)` when explicit total & breakdown exist. */
  discrepancyPaise: number;
};

export type ReceiptTemplate = {
  id: ReceiptTemplateId;
  version: string;
  shopName: string | null;
  detect: RegExp;
  extraSkip?: RegExp;
  extraDiscount?: RegExp;
  extraFee?: RegExp;
};

export const RECEIPT_TEMPLATES: readonly ReceiptTemplate[] = [
  {
    id: "zepto",
    version: "zepto-v1",
    shopName: "Zepto",
    detect: /\bzepto\b/i,
    extraSkip: /^(?:zepto\s*(?:order\s*summary|pass|super\s*saver)|delivered\s+in\s+\d+)/i,
    extraDiscount: /\b(?:zepto\s*cash|free\s*cash|super\s*saver\s*(?:discount|savings?))\b/i,
    extraFee: /\b(?:handling\s*(?:charge|fee)|late\s*night\s*fee|small\s*cart\s*fee)\b/i,
  },
  {
    id: "blinkit",
    version: "blinkit-v1",
    shopName: "Blinkit",
    detect: /\bblinkit\b/i,
    extraSkip: /^(?:blinkit\s*(?:order|invoice)|shipment\s*\d+|arrived\s+in)/i,
    extraDiscount: /\b(?:blinkit\s*cash|promo\s*discount)\b/i,
    extraFee: /\b(?:high\s*demand\s*surge|surge\s*charge|handling\s*charge)\b/i,
  },
  {
    id: "instamart",
    version: "instamart-v1",
    shopName: "Swiggy Instamart",
    detect: /\b(?:swiggy\s*instamart|instamart)\b/i,
    extraSkip: /^(?:swiggy\s*instamart|instamart\s*(?:order|bill)|item\s*bill\b)/i,
    extraDiscount: /\b(?:swiggy\s*money|swiggy\s*one\s*(?:discount|benefit)|instamart\s*cash)\b/i,
    extraFee: /\b(?:delivery\s*partner\s*fee|partner\s*tip|handling\s*fee)\b/i,
  },
  {
    id: "swiggy",
    version: "swiggy-v1",
    shopName: "Swiggy",
    detect: /\bswiggy\b/i,
    extraSkip: /^(?:swiggy\s*(?:order|food|bill)|restaurant\s*bill|bill\s*details)/i,
    extraDiscount: /\b(?:swiggy\s*one|swiggy\s*money|restaurant\s*discount)\b/i,
    extraFee: /\b(?:restaurant\s*packaging(?:\s*charges?)?|gst\s*and\s*restaurant\s*charges?|platform\s*fee)\b/i,
  },
  {
    id: "zomato",
    version: "zomato-v1",
    shopName: "Zomato",
    detect: /\bzomato\b/i,
    extraSkip: /^(?:zomato\s*(?:order|bill|summary)|order\s*from|restaurant\s*bill)/i,
    extraDiscount: /\b(?:zomato\s*(?:gold|credits?|promo)|gold\s*discount)\b/i,
    extraFee: /\b(?:restaurant\s*packaging(?:\s*charges?)?|delivery\s*partner\s*fee|feeding\s*india)\b/i,
  },
];

const GENERIC_TEMPLATE: ReceiptTemplate = {
  id: "generic",
  version: "generic-v1",
  shopName: null,
  detect: /.*/,
};

const OTHER_BRANDS: [RegExp, string][] = [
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
  /^(?:order\s*(?:id|no|#)|date|time|paid\s*(?:via|using)|payment\s*(?:method|mode|status)|upi\s*ref|utr|rrn|invoice|saving|you\s*saved|total\s*savings?|mrp|gstin|fssai|bill\s*(?:details|summary)|order\s*summary|items?\s*in\s*(?:order|cart)|delivered\s*to)\b/i;
const SUBTOTAL_LINE = /\b(?:item\s*total|item\s*bill|sub\s*total|subtotal|items?\s*total)\b/i;
const TOTAL_LINE =
  /(?:\b(?:grand\s*total|to\s*pay|total\s*paid|order\s*total|bill\s*total|total\s*bill|amount\s*paid|net\s*payable|total)\b|कुल|भुगतान)/i;
const REFUND_LINE =
  /(?:\b(?:refund(?:ed)?|wallet\s*refund|zepto\s*cash\s*refund|swiggy\s*money\s*refund|credit\s*refund|item\s*unavailable\s*refund|partial\s*refund)\b|रिफंड|वापसी)/i;
const DISCOUNT_LINE = /(?:\b(?:discount|coupon|promo|cashback|free\s*cash|credits?|offer|saved)\b|छूट)/i;
const FEE_LINE =
  /(?:\b(?:delivery\s*(?:fee|charge|charges|partner(?:\s*fee)?)?|handling\s*(?:fee|charge|charges)|platform\s*(?:fee|charge)|pack(?:ing|aging)\s*(?:fee|charge|charges)|restaurant\s*packaging(?:\s*charges?)?|small\s*cart\s*(?:fee|charge)|rain\s*(?:fee|surge|charge)|surge\s*(?:fee|charge)|high\s*demand\s*surge|late\s*night\s*fee|feeding\s*india|gst|taxes?(?:\s*(?:&|and)\s*(?:charges|fees))?|cgst|sgst|(?:delivery\s*(?:partner\s*)?)?tip)\b|डिलीवरी\s*शुल्क|शुल्क)/i;

export function classifyFeeKind(rawName: string): ReceiptFeeKind {
  const clean = rawName.trim();
  if (/\b(?:tip|partner\s*tip|delivery\s*(?:partner\s*)?tip|tip\s*(?:for|your)\s*delivery\s*partner)\b/i.test(clean)) {
    return "tip";
  }
  if (/\b(?:gst|cgst|sgst|taxes?(?:\s*(?:&|and)\s*(?:charges|fees))?)\b/i.test(clean)) {
    return "tax";
  }
  return "delivery_handling";
}

function normalizeItemLabel(raw: string): string {
  const clean = raw
    .replace(/^[\s•*\-]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(?:delivery\s*(?:fee|charge|charges|partner(?:\s*fee)?)?|डिलीवरी\s*शुल्क)$/i.test(clean)) {
    return "Delivery fee";
  }
  if (/^(?:handling\s*(?:fee|charge|charges)|शुल्क)$/i.test(clean)) return "Handling fee";
  if (/^platform\s*(?:fee|charge)$/i.test(clean)) return "Platform fee";
  if (/^(?:pack(?:ing|aging)\s*(?:fee|charge|charges)|restaurant\s*packaging(?:\s*charges?)?)$/i.test(clean)) {
    return "Packaging charge";
  }
  if (/^(?:small\s*cart\s*(?:fee|charge)|rain\s*(?:fee|surge|charge)|surge\s*(?:fee|charge)|high\s*demand\s*surge|late\s*night\s*fee)$/i.test(clean)) {
    return "Delivery fee";
  }
  if (/^(?:gst|cgst|sgst|taxes?(?:\s*(?:&|and)\s*(?:charges|fees))?|gst\s*and\s*restaurant\s*charges?)$/i.test(clean)) {
    return "Taxes & GST";
  }
  if (/\btip\b/i.test(clean)) return "Tip";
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

function parseQtyAndName(beforePrice: string): { namePart: string; qty: number } {
  let qty = 1;
  let namePart = beforePrice.trim();
  const prefixQty = namePart.match(/^(\d{1,2})\s*[x×*]\s+(.+)$/i);
  const suffixQty = namePart.match(/^(.+?)\s+[x×*]\s*(\d{1,2})$/i);
  const parenQty = namePart.match(/^(.+?)\s*\((\d{1,2})\)$/);
  const qtyCol = namePart.match(/^(.+?)\s+qty[:\s]+(\d{1,2})$/i);
  if (prefixQty) {
    qty = Math.max(1, Number(prefixQty[1]));
    namePart = prefixQty[2];
  } else if (suffixQty) {
    namePart = suffixQty[1];
    qty = Math.max(1, Number(suffixQty[2]));
  } else if (parenQty) {
    namePart = parenQty[1];
    qty = Math.max(1, Number(parenQty[2]));
  } else if (qtyCol) {
    namePart = qtyCol[1];
    qty = Math.max(1, Number(qtyCol[2]));
  }
  return { namePart: namePart.trim(), qty };
}

function parseQtyOnlySegment(segment: string): number | null {
  const trimmed = segment.trim();
  if (!trimmed) return 1;
  const m1 = trimmed.match(/^(\d{1,2})\s*[x×*]$/i);
  if (m1) return Math.max(1, Number(m1[1]));
  const m2 = trimmed.match(/^(?:qty|q)[:\s]*(\d{1,2})$/i);
  if (m2) return Math.max(1, Number(m2[1]));
  const m3 = trimmed.match(/^(\d{1,2})\s*(?:pcs?|packs?|units?|nos?)$/i);
  if (m3) return Math.max(1, Number(m3[1]));
  return null;
}

export function selectReceiptTemplate(text: string): ReceiptTemplate {
  return RECEIPT_TEMPLATES.find((t) => t.detect.test(text)) ?? GENERIC_TEMPLATE;
}

export function parseReceiptText(rawInput: string): ParsedReceipt {
  const text = normalizeReceiptDigits(rawInput);
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const template = selectReceiptTemplate(text);
  let shopName: string | null = template.shopName;
  if (!shopName) {
    for (const [re, brand] of OTHER_BRANDS) {
      if (re.test(text)) {
        shopName = brand;
        break;
      }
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
  let refundPaise = 0;
  let deliveryHandlingPaise = 0;
  let taxPaise = 0;
  let tipPaise = 0;
  const lines: ReceiptLine[] = [];
  const feeLines: ReceiptLine[] = [];
  let pendingItemTitle: string | null = null;

  for (const line of rawLines) {
    const amtMatches = [...line.matchAll(/(?:₹|rs\.?|inr|रुपये|रु\.?)\s*([\d,]+(?:\.\d{1,2})?)/gi)];
    const lastAmt = amtMatches.length ? toPaise(amtMatches[amtMatches.length - 1][1]) : null;
    const isZeroFreeLine = amtMatches.length > 0 && lastAmt === null;

    if (REFUND_LINE.test(line)) {
      pendingItemTitle = null;
      if (lastAmt) refundPaise += lastAmt;
      continue;
    }
    if (DISCOUNT_LINE.test(line) || template.extraDiscount?.test(line)) {
      pendingItemTitle = null;
      if (lastAmt) discountPaise += lastAmt;
      continue;
    }
    if (SUBTOTAL_LINE.test(line)) {
      pendingItemTitle = null;
      if (lastAmt) statedSubtotalPaise = lastAmt;
      continue;
    }
    if (TOTAL_LINE.test(line)) {
      pendingItemTitle = null;
      if (lastAmt) explicitTotalPaise = lastAmt;
      continue;
    }
    if (SKIP_LINE.test(line) || template.extraSkip?.test(line) || isZeroFreeLine) {
      pendingItemTitle = null;
      continue;
    }

    if (!lastAmt) {
      // Buffer candidate item name when OCR splits "Amul Milk" and "2 x ₹27  ₹54" across two rows.
      if (
        line.length >= 2 &&
        line.length <= 60 &&
        !/^(?:zepto|blinkit|swiggy|swiggy\s*instamart|instamart|zomato|bigbasket|dmart|amazon|flipkart)$/i.test(line)
      ) {
        pendingItemTitle = line;
      } else {
        pendingItemTitle = null;
      }
      continue;
    }

    const firstAmtIdx = amtMatches[0].index ?? 0;
    const lastAmtIdx = amtMatches[amtMatches.length - 1].index ?? 0;
    const beforeFirstAmt = line.slice(0, firstAmtIdx).replace(/[-–:|·]+$/, "").trim();
    const beforeLastAmt = line.slice(0, lastAmtIdx).replace(/[-–:|·]+$/, "").trim();

    let resolvedTitle = beforeLastAmt;
    let qtyFromSecondLine: number | null = null;
    const pendingQty = pendingItemTitle ? parseQtyOnlySegment(beforeFirstAmt) : null;
    if (pendingItemTitle && pendingQty !== null) {
      resolvedTitle = pendingItemTitle;
      qtyFromSecondLine = pendingQty;
    } else if (amtMatches.length >= 2 && beforeFirstAmt) {
      // Supports "Amul Milk  2 x ₹27  ₹54" or "Amul Milk  ₹60  ₹54" (MRP + sale price).
      const unitCheck = beforeFirstAmt.match(/^(.+?)\s+(\d{1,2})\s*[x×*]$/i);
      if (unitCheck) {
        resolvedTitle = `${unitCheck[2]} x ${unitCheck[1]}`;
      } else {
        resolvedTitle = beforeFirstAmt;
      }
    }
    pendingItemTitle = null;

    if (!resolvedTitle || resolvedTitle.length < 2) continue;

    const { namePart, qty: parsedQty } = parseQtyAndName(resolvedTitle);
    const qty = qtyFromSecondLine ?? parsedQty;

    const isFee = FEE_LINE.test(namePart) || Boolean(template.extraFee?.test(namePart));
    const name = normalizeItemLabel(namePart);
    if (name.length < 2) continue;

    if (isFee) {
      const feeKind = classifyFeeKind(namePart);
      if (feeKind === "tip") tipPaise += lastAmt;
      else if (feeKind === "tax") taxPaise += lastAmt;
      else deliveryHandlingPaise += lastAmt;
      addMergedLine(feeLines, { name, qty, amountPaise: lastAmt, isFee: true });
    } else {
      addMergedLine(lines, { name, qty, amountPaise: lastAmt, isFee: false });
    }
  }

  const itemsSubtotalPaise = lines.reduce((s, l) => s + l.amountPaise, 0);
  const feesPaise = feeLines.reduce((s, l) => s + l.amountPaise, 0);
  const netCalculated = Math.max(0, itemsSubtotalPaise + feesPaise - discountPaise - refundPaise);

  const hasExplicitTotal = explicitTotalPaise !== null;
  const hasBreakdown = lines.length > 0 || feeLines.length > 0;
  const grandTotalPaise =
    explicitTotalPaise ?? (netCalculated > 0 ? netCalculated : refundPaise > 0 ? refundPaise : null);
  const discrepancyPaise =
    hasExplicitTotal && grandTotalPaise !== null && hasBreakdown ? grandTotalPaise - netCalculated : 0;

  return {
    templateId: template.id,
    templateVersion: template.version,
    shopName,
    upiRef,
    lines,
    feeLines,
    statedSubtotalPaise,
    itemsSubtotalPaise,
    deliveryHandlingPaise,
    taxPaise,
    tipPaise,
    feesPaise,
    discountPaise,
    refundPaise,
    grandTotalPaise,
    hasExplicitTotal,
    discrepancyPaise,
  };
}
