import { PARSER_VERSION, parseSms, type ParsedTxn } from "./index";
import { maskMessage } from "./util";
import sbi from "../../../tests/sms-corpus/sbi.json";
import synthetic from "../../../tests/sms-corpus/synthetic.json";
import negative from "../../../tests/sms-corpus/negative.json";

type Expected = {
  amountPaise?: number;
  direction?: "debit" | "credit";
  last4?: string;
  payee?: string | null;
  upiRef?: string | null;
  date?: string | null;
  balancePaise?: number | null;
  card?: boolean;
  kind?: string;
  type?: "ignore" | "unrecognised";
  reason?: string;
};
type Sample = { sender: string; body: string; receivedAt: number; expected: Expected; synthetic?: boolean };

const positives = [...(sbi as Sample[]), ...(synthetic as Sample[]).filter((s) => !s.expected.type)];
const negatives = [...(negative as Sample[]), ...(synthetic as Sample[]).filter((s) => s.expected.type)];

/** Every field the corpus states; differences are listed, never the message text. */
function diff(s: Sample, r: ParsedTxn) {
  const e = s.expected;
  const out: string[] = [];
  const check = (field: string, got: unknown, want: unknown) => {
    if (want !== undefined && got !== want) out.push(`${field}: got ${String(got)}, want ${String(want)}`);
  };
  check("amountPaise", r.amountPaise, e.amountPaise);
  check("direction", r.direction, e.direction);
  check("last4", r.last4, e.last4);
  check("payee", r.payee, e.payee);
  check("upiRef", r.upiRef, e.upiRef);
  check("date", r.statedDate, e.date);
  check("balancePaise", r.balancePaise, e.balancePaise);
  check("card", r.card, e.card ?? false);
  if (e.kind === "card_bill") check("hint", r.hint, "card_bill");
  return out;
}

describe("SMS corpus (B3, B6)", () => {
  it("has enough real and synthetic samples", () => {
    expect(positives.length).toBeGreaterThanOrEqual(50);
    expect(negatives.length).toBeGreaterThanOrEqual(50);
    expect(PARSER_VERSION).toBeGreaterThan(0);
  });

  it("reads every field of every payment message", () => {
    const failures: string[] = [];
    positives.forEach((s, i) => {
      const r = parseSms(s);
      if (r.type !== "txn") failures.push(`#${i} ${s.sender}: ${r.type}`);
      else {
        const d = diff(s, r);
        if (d.length) failures.push(`#${i} ${s.sender}: ${d.join("; ")}`);
      }
    });
    expect(failures).toEqual([]);
  });

  it("gets ≥ 99% of amounts right (B3)", () => {
    const right = positives.filter((s) => {
      const r = parseSms(s);
      return r.type === "txn" && r.amountPaise === s.expected.amountPaise;
    }).length;
    expect(right / positives.length).toBeGreaterThanOrEqual(0.99);
  });

  it("never turns a non-payment into a payment (B6)", () => {
    const wrong = negatives
      .map((s, i) => ({ i, sender: s.sender, r: parseSms(s), e: s.expected }))
      .filter(({ r, e }) => r.type === "txn" || (e.type === "unrecognised" && r.type !== "unrecognised"));
    expect(wrong.map(({ i, sender, r }) => `#${i} ${sender}: ${r.type}`)).toEqual([]);
  });

  it("gives the stated ignore reasons for synthetic negatives", () => {
    for (const s of (synthetic as Sample[]).filter((x) => x.expected.reason)) {
      expect(parseSms(s)).toEqual({ type: "ignore", reason: s.expected.reason });
    }
  });
});

describe("edge cases (PRD §11)", () => {
  const at = Date.UTC(2025, 10, 20, 6, 0); // 20 Nov 2025, 11:30 IST
  const sms = (body: string, receivedAt = at, sender = "AX-SBIUPI-S") => parseSms({ sender, body, receivedAt });

  it("#3 ignores failed, declined and pending payments", () => {
    expect(sms("UPI txn of Rs.50.00 to x@oksbi declined by bank. Ref 512345678999")).toMatchObject({ type: "ignore" });
    expect(sms("Your payment of Rs 99 is pending. Do not retry.")).toEqual({ type: "ignore", reason: "pending" });
  });

  it("#4 marks refunds and reversals", () => {
    const r = sms("Rs.120.00 credited to your A/c X9970 as refund of UPI txn Ref 512345678111");
    expect(r).toMatchObject({
      type: "txn",
      direction: "credit",
      amountPaise: 12000,
      hint: "refund",
      upiRef: "512345678111",
    });
  });

  it("#7 keeps autopay debits and ignores mandate set-up", () => {
    expect(sms("Rs.149.00 debited from A/c X9970 for UPI mandate towards NETFLIX. Ref 512345678222")).toMatchObject({
      type: "txn",
      amountPaise: 14900,
    });
    expect(
      sms("Your UPI-Mandate for Rs.149.00 is successfully created towards NETFLIX from A/c No: XXXXXX9970."),
    ).toEqual({
      type: "ignore",
      reason: "mandate",
    });
  });

  it("#8 a changed format that still looks financial is unrecognised, not dropped", () => {
    expect(sms("Your A/C X9970 has been debited. Ref 512345678333.")).toEqual({ type: "unrecognised" });
  });

  it("#25 uses the SMS time, the stated day for delayed SMS, and never a future date", () => {
    const same = sms("Dear UPI user A/C X9970 debited by 20.0 on date 20Nov25 trf to TEA Refno 512345678444 If not u?");
    expect(same).toMatchObject({ type: "txn", occurredAt: at, statedDate: "2025-11-20" });

    const delayed = sms(
      "Dear UPI user A/C X9970 debited by 20.0 on date 18Nov25 trf to TEA Refno 512345678555 If not u?",
    );
    expect(delayed).toMatchObject({ statedDate: "2025-11-18", occurredAt: Date.UTC(2025, 10, 18, 6, 30) });

    const future = sms(
      "Dear UPI user A/C X9970 debited by 20.0 on date 25Nov25 trf to TEA Refno 512345678666 If not u?",
    );
    expect(future.type === "txn" && future.occurredAt).toBe(at);
  });

  it("ignores receipts from merchants, refunds not yet credited, and account notices", () => {
    expect(sms("Hi, recharge of Rs. 299 successfully credited to your mobile number.", at, "VM-AIRTEL-S")).toEqual({
      type: "ignore",
      reason: "merchant",
    });
    expect(sms("We have received a payment of Rs.5000 against your rent. Thank you.", at, "AD-RENTCO-S")).toEqual({
      type: "ignore",
      reason: "merchant",
    });
    expect(
      sms("Refund of Rs. 114.00 for your order has been initiated and will be credited by Sep 28.", at, "AX-SBIUPI-S"),
    ).toEqual({ type: "ignore", reason: "upcoming" });
    expect(sms("A request has been received to recover your account. If not done by you, call us.")).toEqual({
      type: "ignore",
      reason: "info",
    });
  });

  it("ignores promos and plain information", () => {
    expect(sms("Get a pre-approved loan of Rs 5,00,000. Apply now!")).toEqual({ type: "ignore", reason: "promo" });
    expect(sms("SBI branches will remain open on Sunday.")).toEqual({ type: "ignore", reason: "info" });
  });
});

describe("maskMessage (B9)", () => {
  it("keeps the layout but hides numbers, UPI IDs and names", () => {
    const masked = maskMessage(
      "Dear UPI user A/C X9970 debited by 33.74 on date 12Jan26 trf to UMBIKA SHAHU Refno 101793158714 from ravi@okaxis",
    );
    expect(masked).not.toMatch(/9970|33\.74|UMBIKA|1017|ravi@/);
    expect(masked).toContain("debited by 99.99 on date 99Jan99 trf to NAME");
    expect(masked).toContain("name@bank");
  });
});
