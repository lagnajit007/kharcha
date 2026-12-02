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

const NOTIF_IGNORE: ["failed" | "pending" | "otp" | "mandate" | "request" | "promo", RegExp][] = [
  ["failed", /\b(failed|declined|unsuccessful|could not|rejected|timed out)\b/i],
  ["pending", /\b(pending|processing|awaiting|initiated)\b/i],
  ["otp", /\b(otp|one[- ]time password|verification code|pin)\b/i],
  ["mandate", /\b(mandate|autopay set|autopay created|autopay paused)\b/i],
  ["request", /\b(requested money|has requested|collect request|pay request|requesting ₹|approve payment)\b/i],
  [
    "promo",
    /\b(scratch card|you won|won ₹|cashback offer|earn upto|up to ₹|credit score|loan|offer|reward|win ₹|unlock now|flat ₹\d+ off)\b/i,
  ],
];

const DEBIT_RE = /\b(paid|sent|debited|payment of|you paid|spent|transferred|bill payment)\b/i;
const CREDIT_RE = /\b(received|credited|got paid|refund|refunded|cashback received)\b/i;

function extractPayee(title: string, text: string): string | null {
  for (const part of [title, text, `${title} ${text}`]) {
    const line = part.replace(/\s+/g, " ").trim();
    if (!line) continue;
    const toMatch = line.match(
      /\b(?:paid|sent|transferred|payment of)\s+(?:₹|Rs\.?|INR)?\s*[\d,.]+\s+(?:to|at|towards)\s+(.+?)(?:\s+(?:via|using|from|successful|completed|credited|debited|on|ref|utr|upi)\b|[.!|]|$)/i,
    );
    if (toMatch?.[1]) return clean(toMatch[1]);

    const fromMatch = line.match(
      /\b(?:received|credited|got paid)\s+(?:₹|Rs\.?|INR)?\s*[\d,.]+\s+(?:from|by)\s+(.+?)(?:\s+(?:via|using|into|in|credited|debited|on|ref|utr|upi)\b|[.!|]|$)/i,
    );
    if (fromMatch?.[1]) return clean(fromMatch[1]);
  }

  const leadTo = text.match(/^(?:to|from)\s+(.+?)(?:\s+(?:via|on|ref)\b|[.!|]|$)/i);
  if (leadTo?.[1]) return clean(leadTo[1]);

  // GPay often uses notification title = payee name, text = "Paid ₹20" or "You paid ₹20"
  if (
    title.trim() &&
    findAmount(title) === null &&
    !/\b(gpay|google pay|phonepe|paytm|navi|bhim|amazon|cred|payment|upi)\b/i.test(title)
  ) {
    return clean(title);
  }
  const combined = `${title} ${text}`.replace(/\s+/g, " ").trim();
  const upi = combined.match(UPI_ID);
  return upi ? upi[0] : null;
}

/**
 * Pure parser for UPI app notifications (PRD B4). Supports GPay, PhonePe, Paytm, Navi, BHIM,
 * Amazon Pay, and CRED; ignores promos, requests, pending, and failed alerts.
 */
export function parseNotification(input: NotificationInput): ParseResult {
  const upiApp = upiAppFromPackage(input.packageName);
  if (!upiApp) return { type: "ignore", reason: "merchant" };

  const title = input.title.trim();
  const text = input.text.trim();
  const combined = [title, text].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  if (!combined) return { type: "ignore", reason: "info" };

  for (const [reason, re] of NOTIF_IGNORE) {
    if (re.test(combined)) return { type: "ignore", reason };
  }

  const amountPaise = findAmount(combined);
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
