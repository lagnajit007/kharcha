import type { UpiApp } from "@/lib/starter";
import type { ParseResult } from "./index";
import { UPI_ID, clean, findAmount } from "./util";

export type NotificationInput = {
  packageName: string;
  title: string;
  text: string;
  receivedAt: number;
};

export const UPI_PACKAGE_MAP: Record<string, UpiApp> = {
  "com.google.android.apps.nbu.paisa.user": "gpay",
  "com.phonepe.app": "phonepe",
  "net.one97.paytm": "paytm",
  "com.naviapp": "navi",
  "in.org.npci.upiapp": "bhim",
  "in.amazon.mShop.android.shopping": "amazonpay",
  "com.dreamplug.androidapp": "cred",
};

export function upiAppFromPackage(packageName: string): UpiApp | null {
  return UPI_PACKAGE_MAP[packageName.trim()] ?? null;
}

const HARD_IGNORE: ["failed" | "pending" | "otp" | "mandate" | "request", RegExp][] = [
  ["failed", /\b(failed|declined|unsuccessful|could not|couldn't|rejected|timed out|cancelled|canceled)\b/i],
  ["pending", /\b(pending|processing|awaiting|in progress)\b|\bpayment initiated\b/i],
  [
    "otp",
    /\b(otp|one[- ]time password|verification code)\b|\b(?:enter|set|reset|wrong|incorrect|change)\b.{0,20}\bupi pin\b/i,
  ],
  ["mandate", /\b(autopay set|autopay created|autopay paused|mandate created|mandate registered|mandate revoked)\b/i],
  [
    "request",
    /\b(requested money|has requested|collect request|pay request|requesting (?:₹|rs\.?|re\.?|inr)|approve payment|wants you to pay|approve to pay)\b/i,
  ],
];

const COMPLETED_TXN_PHRASE =
  /\b(you paid|paid\s+(?:₹|rs\.?|re\.?|inr|to\b)|(?:₹|rs\.?|re\.?|inr)\s*[\d,.]+\s+(?:paid|sent|debited|credited|received)|sent\s+(?:₹|rs\.?|re\.?|inr)|debited|credited\s+to|received\s+(?:₹|rs\.?|re\.?|inr)|got paid|bill payment)\b/i;

const PROMO_RE =
  /\b(scratch card|you won|won ₹|cashback offer|earn up ?to|up to ₹|credit score|loan|offer|reward|win ₹|unlock now|flat ₹\d+ off|cashback)\b/i;

const DEBIT_RE = /\b(paid|sent|debited|payment of|you paid|spent|transferred|bill payment|payment to|paid to)\b/i;
const CREDIT_RE = /\b(received|credited|got paid|refund|refunded|cashback received)\b/i;

const GENERIC_TITLE_RE =
  /\b(gpay|google pay|phonepe|paytm|navi|bhim|amazon pay|amazon|cred|payment|upi|transaction)\b/i;

function extractPayee(title: string, text: string): string | null {
  for (const part of [title, text, `${title} ${text}`]) {
    const line = part.replace(/\s+/g, " ").trim();
    if (!line) continue;

    const toMatch = line.match(
      /\b(?:paid|sent|transferred|payment of|payment|you paid)\s+(?:(?:₹|Rs\.?|Re\.?|INR)\s*[\d,.]+\s+)?(?:to|at|towards)\s+(.+?)(?:\s+(?:of|via|using|from|successful|completed|credited|debited|on|ref|utr|rrn|upi)\b|[.!|•]|$)/i,
    );
    if (toMatch?.[1]) return clean(toMatch[1]);

    const amtToMatch = line.match(
      /(?:₹|Rs\.?|Re\.?|INR)\s*[\d,.]+\s+(?:paid|sent|transferred)\s+(?:to|at|towards)\s+(.+?)(?:\s+(?:via|using|from|successful|completed|on|ref|utr|rrn|upi)\b|[.!|•]|$)/i,
    );
    if (amtToMatch?.[1]) return clean(amtToMatch[1]);

    const youPaidDirect = line.match(
      /\byou paid\s+([A-Za-z][A-Za-z0-9 &'.-]{1,40}?)\s+(?:₹|Rs\.?|Re\.?|INR)\s*[\d,.]+/i,
    );
    if (youPaidDirect?.[1]) return clean(youPaidDirect[1]);

    const fromMatch = line.match(
      /\b(?:received|credited|got paid)\s+(?:(?:₹|Rs\.?|Re\.?|INR)\s*[\d,.]+\s+)?(?:from|by)\s+(.+?)(?:\s+(?:via|using|into|in|credited|debited|on|ref|utr|rrn|upi)\b|[.!|•]|$)/i,
    );
    if (fromMatch?.[1]) return clean(fromMatch[1]);
  }

  const leadTo = text.match(/^(?:to|from)\s+(.+?)(?:\s+(?:via|on|ref|utr)\b|[.!|•]|$)/i);
  if (leadTo?.[1]) return clean(leadTo[1]);

  // GPay frequently sets notification title = payee/merchant name and text = "Paid ₹20" / "You paid ₹1"
  if (title.trim() && findAmount(title) === null && !GENERIC_TITLE_RE.test(title)) {
    return clean(title);
  }
  const combined = `${title} ${text}`.replace(/\s+/g, " ").trim();
  const upi = combined.match(UPI_ID);
  return upi ? upi[0] : null;
}

/**
 * Pure parser for UPI app notifications (PRD B4).
 * Supports GPay, PhonePe, Paytm, Navi, BHIM, Amazon Pay, and CRED.
 * Rejects failed/pending/request/OTP/mandate alerts cleanly, evaluates completed payment signals
 * before promotional tail words ("Check reward"), and parses ₹1 / Re 1 formats accurately.
 */
export function parseNotification(input: NotificationInput): ParseResult {
  const upiApp = upiAppFromPackage(input.packageName);
  if (!upiApp) return { type: "ignore", reason: "merchant" };

  const title = input.title.trim();
  const text = input.text.trim();
  const combined = [title, text].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  if (!combined) return { type: "ignore", reason: "info" };

  for (const [reason, re] of HARD_IGNORE) {
    if (re.test(combined)) return { type: "ignore", reason };
  }

  const amountPaise = findAmount(combined);
  const hasPromoLure = PROMO_RE.test(combined);
  if (hasPromoLure && (!COMPLETED_TXN_PHRASE.test(combined) || amountPaise === null)) {
    return { type: "ignore", reason: "promo" };
  }

  const isDebit = DEBIT_RE.test(combined);
  const isCredit = CREDIT_RE.test(combined);

  if (amountPaise === null || (!isDebit && !isCredit)) {
    if (amountPaise !== null) return { type: "unrecognised" };
    return { type: "ignore", reason: "info" };
  }

  const direction: "debit" | "credit" = isCredit && !isDebit ? "credit" : "debit";
  const payee = extractPayee(title, text);
  const upi = combined.match(UPI_ID)?.[0] ?? null;
  const ref = combined.match(/\b(?:UPI|Ref(?:erence)?(?: No)?|RRN|UTR)\s*[:#.]?\s*(\d{12})\b/i)?.[1] ?? null;
  const hint =
    direction === "credit" && /\b(refund|refunded|reversed|reversal)\b/i.test(combined)
      ? "refund"
      : /\bcredit\s*card\s*bill\b/i.test(combined)
        ? "card_bill"
        : null;

  return {
    type: "txn",
    bank: null,
    upiApp,
    amountPaise,
    direction,
    last4: null,
    payee,
    upiId: upi,
    upiRef: ref,
    statedDate: null,
    occurredAt: input.receivedAt,
    balancePaise: null,
    card: false,
    hint,
  };
}
