/**
 * On-device parser for shared/pasted order receipts & UPI confirmations (PRD D1, D3, D4).
 * Pure TypeScript, zero network dependency. Money in integer paise.
 */
import { splitEvenly } from "@/lib/split";

export type ReceiptLine = {
  name: string;
  qty: number;
  amountPaise: number;
};

export type ParsedReceipt = {
  shopName: string | null;
  totalPaise: number | null;
  upiRef: string | null;
  lines: ReceiptLine[];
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

function toPaise(raw: string): number | null {
  const n = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0 || n > 10_00_000) return null;
  return Math.round(n * 100);
}

const SKIP_LINE =
  /^(?:order\s*(?:id|no|#)|date|time|paid\s*via|payment|upi\s*ref|utr|invoice|tax|subtotal|item\s*total|saving|gst|mrp)\b/i;
const TOTAL_LINE = /\b(?:grand\s*total|to\s*pay|total\s*paid|order\s*total|bill\s*total|amount\s*paid|total)\b/i;
const DISCOUNT_LINE = /\b(?:discount|coupon|promo|cashback|free\s*cash|credits?)\b/i;

function normalizeItemLabel(raw: string): string {
  const clean = raw
    .replace(/^[\s•*\-]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(?:delivery\s*(?:fee|charge)|handling\s*(?:fee|charge)|platform\s*fee|packing\s*charge)/i.test(clean)) {
    return "Delivery fee";
  }
  if (/^tip\b/i.test(clean)) return "Tip";
  return clean.slice(0, 60);
}

export function parseReceiptText(text: string): ParsedReceipt {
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

  let totalPaise: number | null = null;
  const parsedLines: ReceiptLine[] = [];

  for (const line of rawLines) {
    // Negative discount/coupon lines are skipped from line items; we adjust totals afterwards if needed
    if (DISCOUNT_LINE.test(line)) continue;

    const amtMatches = [...line.matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi)];
    const lastAmt = amtMatches.length ? toPaise(amtMatches[amtMatches.length - 1][1]) : null;

    if (TOTAL_LINE.test(line)) {
      if (lastAmt) totalPaise = lastAmt;
      continue;
    }
    if (SKIP_LINE.test(line)) continue;

    if (!lastAmt) continue;

    // Strip trailing price from label portion
    const beforePrice = line
      .slice(0, amtMatches[amtMatches.length - 1].index)
      .replace(/[-–:|]+$/, "")
      .trim();
    if (!beforePrice || beforePrice.length < 2) continue;

    // Extract quantity prefix (`2 x Milk`) or suffix (`Milk x 2`, `Milk ×3`)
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

    const name = normalizeItemLabel(namePart);
    if (name.length < 2) continue;

    const prev = parsedLines.find((l) => l.name.toLowerCase() === name.toLowerCase());
    if (prev) {
      prev.qty += qty;
      prev.amountPaise += lastAmt;
    } else {
      parsedLines.push({ name, qty, amountPaise: lastAmt });
    }
  }

  if (!totalPaise) {
    const sum = parsedLines.reduce((s, l) => s + l.amountPaise, 0);
    if (sum > 0) totalPaise = sum;
  }

  // Reconcile item line sum to totalPaise if discounts/taxes caused a small difference
  if (totalPaise && parsedLines.length > 0) {
    const lineSum = parsedLines.reduce((s, l) => s + l.amountPaise, 0);
    if (lineSum !== totalPaise) {
      const ratios = splitEvenly(totalPaise, parsedLines.length);
      if (lineSum <= 0) {
        parsedLines.forEach((l, i) => {
          l.amountPaise = ratios[i];
        });
      } else {
        let allocated = 0;
        for (let i = 0; i < parsedLines.length; i++) {
          if (i === parsedLines.length - 1) {
            const rem = totalPaise - allocated;
            if (rem > 0) parsedLines[i].amountPaise = rem;
          } else {
            const scaled = Math.max(1, Math.round((parsedLines[i].amountPaise / lineSum) * totalPaise));
            parsedLines[i].amountPaise = scaled;
            allocated += scaled;
          }
        }
      }
    }
  }

  return { shopName, totalPaise, upiRef, lines: parsedLines };
}
