/**
 * Bank and UPI SMS parser (PRD v2 B3, B6). Pure TypeScript, runs on the phone, never logs message
 * text. Order: hard ignore rules → bank templates → generic fallback → "unrecognised" for messages
 * that look financial but don't parse (B9). Bump PARSER_VERSION when rules change, so stored
 * messages get re-parsed (edge 8).
 */
import type { UpiApp } from "@/lib/starter";
import { UPI_ID, bankFromSender, clean, findAmount, findStatedDate, last4, occurredAt, toPaise } from "./util";

export const PARSER_VERSION = 3;

export type SmsInput = { id?: number; sender: string; body: string; receivedAt: number };

export type ParsedTxn = {
  type: "txn";
  bank: string | null;
  upiApp?: UpiApp | null;
  amountPaise: number;
  direction: "debit" | "credit";
  last4: string | null;
  /** Payee or payer name as written, else their UPI ID. */
  payee: string | null;
  upiId: string | null;
  upiRef: string | null;
  statedDate: string | null;
  occurredAt: number;
  balancePaise: number | null;
  card: boolean;
  /** Set when the message itself says what it is. */
  hint: "card_bill" | "refund" | null;
};

export type IgnoreReason =
  "failed" | "pending" | "otp" | "mandate" | "request" | "upcoming" | "promo" | "merchant" | "info";
export type ParseResult = ParsedTxn | { type: "ignore"; reason: IgnoreReason } | { type: "unrecognised" };

// ---------------------------------------------------------------------------------------------
// 1. Messages that are never a completed payment (B6, edges 3 and 7)
// ---------------------------------------------------------------------------------------------

const IGNORE: [IgnoreReason, RegExp][] = [
  ["failed", /\b(failed|declined|unsuccessful|could not be processed|rejected)\b/i],
  ["pending", /\b(is pending|transaction pending|under process)\b/i],
  ["otp", /\b(otp|one[- ]time password|verification code)\b.*\b(is|for)\b|\b\d{4,8}\b (is|as) (your|the) (otp|code)/i],
  ["mandate", /\bmandate\b.*\b(created|cancelled|canceled|revoked|registered|modified|paused|active)\b|\bUMN\b/i],
  ["request", /\b(has requested money|collect request|requested (rs|inr))\b/i],
  ["upcoming", /\b(will be (debited|deducted|processed|credited)|is due on|due date|has been initiated)\b/i],
];

// ---------------------------------------------------------------------------------------------
// 2. Bank templates. Each returns the fields it can read, or null if the layout doesn't match.
// ---------------------------------------------------------------------------------------------

type Fields = Omit<ParsedTxn, "type" | "bank" | "occurredAt" | "statedDate" | "card" | "hint" | "upiId"> & {
  card?: boolean;
  hint?: ParsedTxn["hint"];
};
type Template = { name: string; match: (body: string) => Fields | null };

const T: Template[] = [
  {
    // Dear UPI user A/C X9970 debited by 33.74 on date 12Jan26 trf to STAR MOBILES Refno 101793158714 …
    name: "sbi-upi-debit",
    match: (b) => {
      const m = b.match(/A\/C X(\d{3,6}) debited by ([\d,.]+) on date \S+ trf to (.+?) Refno (\d{12})/i);
      return (
        m && {
          amountPaise: toPaise(m[2])!,
          direction: "debit",
          last4: last4(m[1]),
          payee: clean(m[3]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // Dear SBI User, your A/c X9970-credited by Rs.1363 on 08Dec25 transfer from RAHUL GUPTA Ref No 425161270850 -SBI
    name: "sbi-upi-credit",
    match: (b) => {
      const m = b.match(/A\/c X(\d{3,6})-credited by Rs\.?\s?([\d,.]+) on \S+ transfer from (.+?) Ref No (\d{12})/i);
      return (
        m && {
          amountPaise: toPaise(m[2])!,
          direction: "credit",
          last4: last4(m[1]),
          payee: clean(m[3]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // Your a/c no. XXXXXXXX9970 is credited by Rs.1.55 on 15-12-25 by a/c linked to mobile 4BW…-NAME (IMPS Ref# 492077969754)-SBI
    name: "sbi-imps-credit",
    match: (b) => {
      const m = b.match(
        /a\/c no\. X+(\d{3,6}) is credited by Rs\.?\s?([\d,.]+) on \S+ by a\/c linked to mobile \S+?-(.+?) \(IMPS Ref# ?(\d{12})\)/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[2])!,
          direction: "credit",
          last4: last4(m[1]),
          payee: clean(m[3]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // Your A/C XXXXX295563 has a debit by transfer of Rs 5,342.19 on 14/11/25. Avl Bal Rs 5,602.36.-SBI
    name: "sbi-cbs-debit",
    match: (b) => {
      const m = b.match(
        /A\/C X+(\d{3,6}) has a debit by (?:transfer|\w+) of Rs\.?\s?([\d,.]+?) on \S+?\.? Avl Bal Rs\.?\s?([\d,.]+?)\.?-SBI/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[2])!,
          direction: "debit",
          last4: last4(m[1]),
          payee: null,
          upiRef: null,
          balancePaise: toPaise(m[3]),
        }
      );
    },
  },
  {
    // Your A/C XXXXX295563 has credit for UPI/NAME/360150340388/6453 of Rs 1.12 on 14/08/25. Avl Bal Rs 27,955.10.-SBI
    name: "sbi-cbs-credit",
    match: (b) => {
      const m = b.match(
        /A\/C X+(\d{3,6}) has credit for (.+?) of Rs\.?\s?([\d,.]+?) on \S+?\.? Avl Bal Rs\.?\s?([\d,.]+?)\.?-SBI/i,
      );
      if (!m) return null;
      const upi = m[2].match(/^UPI\/(.+?)\/(\d{12})\//);
      return {
        amountPaise: toPaise(m[3])!,
        direction: "credit",
        last4: last4(m[1]),
        payee: upi ? clean(upi[1]) : null,
        upiRef: upi ? upi[2] : null,
        balancePaise: toPaise(m[4]),
      };
    },
  },
  {
    // Sent Rs.250.00 \n From HDFC Bank A/C *1234 \n To RAVI SHARMA \n On 05/11/25 \n Ref 512345678901
    name: "hdfc-upi-sent",
    match: (b) => {
      const m = b.match(
        /Sent Rs\.?\s?([\d,.]+)\s+From HDFC Bank A\/C [*X]*(\d{3,6})\s+To (.+?)\s+On \S+\s+Ref (\d{12})/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[1])!,
          direction: "debit",
          last4: last4(m[2]),
          payee: clean(m[3]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // Rs.500.00 credited to HDFC Bank A/c XX1234 on 06-11-25 from VPA ravi@okaxis (UPI 512345678902)
    name: "hdfc-upi-credit",
    match: (b) => {
      const m = b.match(
        /Rs\.?\s?([\d,.]+) credited to HDFC Bank A\/c [*X]*(\d{3,6}) on \S+ from (?:VPA )?(\S+?) \(UPI (\d{12})\)/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[1])!,
          direction: "credit",
          last4: last4(m[2]),
          payee: clean(m[3]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // Spent Rs.1,250.00 On HDFC Bank Card 5678 At AMAZON PAY On 2025-11-07:20:15:11 Bal Rs.45,000.00
    name: "hdfc-card-spend",
    match: (b) => {
      const m = b.match(
        /Spent Rs\.?\s?([\d,.]+) On HDFC Bank Card [*X]*(\d{4}) At (.+?) On \S+?(?: Bal Rs\.?\s?([\d,.]+?)\.?)?(?: Not You|$)/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[1])!,
          direction: "debit",
          last4: m[2],
          payee: clean(m[3]),
          upiRef: null,
          balancePaise: toPaise(m[4]),
          card: true,
        }
      );
    },
  },
  {
    // Payment of Rs 5,000.00 has been received towards your HDFC Bank Credit Card ending 5678.
    name: "card-bill-payment",
    match: (b) => {
      const m = b.match(
        /Payment of (?:Rs\.?|INR)\s?([\d,.]+?) (?:has been )?received (?:towards|on|for) your .*?Credit Card (?:ending |XX)?(\d{4})/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[1])!,
          direction: "credit",
          last4: m[2],
          payee: null,
          upiRef: null,
          balancePaise: null,
          card: true,
          hint: "card_bill",
        }
      );
    },
  },
  {
    // ICICI Bank Acct XX123 debited for Rs 299.00 on 08-Nov-25; GREEN MART credited. UPI:512345678903.
    name: "icici-upi-debit",
    match: (b) => {
      const m = b.match(
        /Acct XX(\d{3,6}) debited (?:for|with) Rs\.?\s?([\d,.]+?) on \S+?;? (.+?) credited\. UPI:(\d{12})/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[2])!,
          direction: "debit",
          last4: last4(m[1]),
          payee: clean(m[3]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // Acct XX123 is credited with Rs 1,000.00 on 09-Nov-25 from RAVI SHARMA. UPI:512345678904-ICICI Bank.
    name: "icici-upi-credit",
    match: (b) => {
      const m = b.match(/Acct XX(\d{3,6}) is credited with Rs\.?\s?([\d,.]+?) on \S+ from (.+?)\. UPI:(\d{12})/i);
      return (
        m && {
          amountPaise: toPaise(m[2])!,
          direction: "credit",
          last4: last4(m[1]),
          payee: clean(m[3]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // INR 640.00 spent using ICICI Bank Card XX4321 on 10-Nov-25 on SWIGGY. Avl Limit: INR 59,360.00.
    name: "icici-card-spend",
    match: (b) => {
      const m = b.match(/INR\s?([\d,.]+?) spent using ICICI Bank Card XX(\d{4}) on \S+ on (.+?)\. Avl/i);
      return (
        m && {
          amountPaise: toPaise(m[1])!,
          direction: "debit",
          last4: m[2],
          payee: clean(m[3]),
          upiRef: null,
          balancePaise: null,
          card: true,
        }
      );
    },
  },
  {
    // INR 150.00 debited \n A/c no. XX5678 \n 11-11-25, 14:22:10 \n UPI/P2M/512345678905/NEW BALAJI TEA \n … Axis Bank
    name: "axis-upi",
    match: (b) => {
      const m = b.match(
        /INR\s?([\d,.]+) (debited|credited)\s+A\/c no\. XX(\d{3,6})\s+\S+ [\d:]+(?: IST)?\s+UPI\/P2[AMP]\/(\d{12})\/([^\n]+)/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[1])!,
          direction: m[2].toLowerCase() === "debited" ? "debit" : "credit",
          last4: last4(m[3]),
          payee: clean(m[5]),
          upiRef: m[4],
          balancePaise: null,
        }
      );
    },
  },
  {
    // Sent Rs.80.00 from Kotak Bank AC X9012 to raj@okicici on 13-11-25.UPI Ref 512345678907.
    // Received Rs.300.00 in your Kotak Bank AC X9012 from ravi@okaxis on 14-11-25.UPI Ref:512345678908.
    name: "kotak-upi",
    match: (b) => {
      const m = b.match(
        /(Sent|Received) Rs\.?\s?([\d,.]+?) (?:from|in your) Kotak Bank AC X(\d{3,6}) (?:to|from) (\S+) on \S+?\.\s?UPI Ref:? ?(\d{12})/i,
      );
      return (
        m && {
          amountPaise: toPaise(m[2])!,
          direction: m[1].toLowerCase() === "sent" ? "debit" : "credit",
          last4: last4(m[3]),
          payee: clean(m[4]),
          upiRef: m[5],
          balancePaise: null,
        }
      );
    },
  },
];

// ---------------------------------------------------------------------------------------------
// 3. Generic fallback for unknown layouts that still name an amount, a direction and an account
// ---------------------------------------------------------------------------------------------

const DEBIT = /\b(debited|spent|sent|paid|withdrawn|debit of)\b/i;
const CREDIT = /\b(credited|received|deposited|credit of)\b/i;
const ACCOUNT = /\b(?:a\/c|acct|ac|account|card)\b[^\d\n]{0,16}?[x*]*(\d{3,6})\b/i;

function generic(body: string): Fields | null {
  const amountPaise = findAmount(body);
  if (!amountPaise) return null;
  const debit = DEBIT.test(body);
  const credit = CREDIT.test(body);
  if (debit === credit) return null; // no direction, or both words (e.g. "debited … credited to")
  const account = body.match(ACCOUNT);
  if (!account) return null;
  const ref = body.match(/\b(?:UPI|Ref(?:erence)?(?: No)?|RRN|UTR|IMPS Ref#?)\s?[:#.]?\s?(\d{12})\b/i);
  const upi = body.match(UPI_ID);
  return {
    amountPaise,
    direction: debit ? "debit" : "credit",
    last4: last4(account[1]),
    payee: upi ? upi[0] : null,
    upiRef: ref ? ref[1] : null,
    balancePaise: toPaise(
      body.match(/\b(?:Avl\.? Bal|Bal(?:ance)?)[:.]?\s?(?:Rs\.?|INR)\s?([\d,]+(?:\.\d{1,2})?)/i)?.[1],
    ),
    card: /\bcard\b/i.test(account[0]),
  };
}

const PROMO = /\b(offer|pre-approved|apply now|cashback|loan|reward points|limited period|win)\b/i;

/** Looks like money moved, but no rule could read it. */
const looksFinancial = (b: string) =>
  (findAmount(b) !== null && (DEBIT.test(b) || CREDIT.test(b))) ||
  (/\b(a\/c|acct)\b/i.test(b) && /\b(debited|credited)\b/i.test(b)) ||
  /(डेबिट|क्रेडिट|जमा|निकासी)/.test(b);

/**
 * Banks and UPI apps. Other senders (telecoms, food apps, landlords, utilities) send receipts for
 * payments the bank SMS already reports, so they never become payments or "unrecognised".
 */
export const isMoneySender = (sender: string) =>
  /(SBI|HDFC|ICICI|AXIS|KOTAK|BNK|BANK|UPI|IDFC|INDUS|YES|CANB|PNB|BOB|UNION|FED|RBL|AUBANK|IOB|UCO|BOI|IDBI|CITI|AMEX|SCB|HSBC|DBS|PAYTM|PHONPE|GPAY|CRED|NAVI|AMZPAY|JUPITER|FIBANK|SLICE|MAHABK|CENTBK|UJJIVN|EQUITS|SURYOD|KARURV|TMB|JSFB|IPPB|AIRBNK|JIOPAY|FAMPAY|FINO|BANDHAN)/i.test(
    sender,
  );

// ---------------------------------------------------------------------------------------------

export function parseSms({ sender, body, receivedAt }: SmsInput): ParseResult {
  const text = body.replace(/\r/g, "");
  if (!isMoneySender(sender)) return { type: "ignore", reason: "merchant" };
  for (const [reason, re] of IGNORE) {
    // An autopay debit names its mandate but is still a payment (edge 7).
    if (reason === "mandate" && /\bdebited\b/i.test(text)) continue;
    if (re.test(text)) return { type: "ignore", reason };
  }

  const fields = T.reduce<Fields | null>((found, t) => found ?? t.match(text), null) ?? generic(text);
  if (!fields) {
    if (looksFinancial(text)) return { type: "unrecognised" };
    return { type: "ignore", reason: PROMO.test(text) ? "promo" : "info" };
  }

  const statedDate = findStatedDate(text);
  const upi = fields.payee && UPI_ID.test(fields.payee) ? fields.payee : (text.match(UPI_ID)?.[0] ?? null);
  return {
    type: "txn",
    bank: bankFromSender(sender),
    amountPaise: fields.amountPaise,
    direction: fields.direction,
    last4: fields.last4,
    payee: fields.payee,
    upiId: upi && !/@ok?(?:sbi|axis|icici|hdfcbank)\.co/i.test(upi) ? upi : null,
    upiRef: fields.upiRef,
    statedDate,
    occurredAt: occurredAt(statedDate, receivedAt),
    balancePaise: fields.balancePaise,
    card: fields.card ?? false,
    hint:
      fields.hint ??
      (fields.direction === "credit" && /\b(refund|refunded|reversed|reversal)\b/i.test(text) ? "refund" : null),
  };
}
