import { parseNotification } from "./notification";

const T0 = Date.parse("2026-11-25T14:30:00+05:30");

describe("parseNotification (PRD B4)", () => {
  it("parses debits and credits from supported UPI apps", () => {
    expect(
      parseNotification({
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Tea stall",
        text: "Paid ₹20",
        receivedAt: T0,
      }),
    ).toMatchObject({
      type: "txn",
      upiApp: "gpay",
      amountPaise: 2000,
      direction: "debit",
      payee: "Tea stall",
    });

    expect(
      parseNotification({
        packageName: "com.phonepe.app",
        title: "Paid ₹250.00 to Swiggy",
        text: "via PhonePe UPI",
        receivedAt: T0,
      }),
    ).toMatchObject({
      type: "txn",
      upiApp: "phonepe",
      amountPaise: 25000,
      direction: "debit",
      payee: "Swiggy",
    });

    expect(
      parseNotification({
        packageName: "net.one97.paytm",
        title: "Received Rs. 500 from Rahul Gupta",
        text: "Credited to your bank account",
        receivedAt: T0,
      }),
    ).toMatchObject({
      type: "txn",
      upiApp: "paytm",
      amountPaise: 50000,
      direction: "credit",
      payee: "Rahul Gupta",
    });

    expect(
      parseNotification({
        packageName: "com.dreamplug.androidapp",
        title: "CRED",
        text: "Credit card bill payment of ₹5,000 successful",
        receivedAt: T0,
      }),
    ).toMatchObject({
      type: "txn",
      upiApp: "cred",
      amountPaise: 500000,
      hint: "card_bill",
    });
  });

  it("ignores non-UPI apps, promos, scratch cards, requests, and failed payments", () => {
    expect(
      parseNotification({
        packageName: "com.whatsapp",
        title: "Rahul",
        text: "Paid ₹500",
        receivedAt: T0,
      }),
    ).toEqual({ type: "ignore", reason: "merchant" });

    expect(
      parseNotification({
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "You won a scratch card!",
        text: "Earn up to ₹50 cashback offer on your next payment",
        receivedAt: T0,
      }),
    ).toEqual({ type: "ignore", reason: "promo" });

    expect(
      parseNotification({
        packageName: "com.phonepe.app",
        title: "Payment failed",
        text: "₹120 to Zomato could not be processed",
        receivedAt: T0,
      }),
    ).toEqual({ type: "ignore", reason: "failed" });

    expect(
      parseNotification({
        packageName: "net.one97.paytm",
        title: "Payment request",
        text: "Raju has requested money ₹100",
        receivedAt: T0,
      }),
    ).toEqual({ type: "ignore", reason: "request" });
  });

  it("handles ₹1, Re 1, promotional suffixes on paid notifications, and Processing -> Paid updates", () => {
    // Completed payment that mentions a reward must NOT be dropped as promo
    expect(
      parseNotification({
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Rahul Kumar",
        text: "Paid ₹1\nCheck your reward in Google Pay",
        receivedAt: T0,
      }),
    ).toMatchObject({
      type: "txn",
      upiApp: "gpay",
      amountPaise: 100,
      direction: "debit",
      payee: "Rahul Kumar",
    });

    // Singular Re 1 paid format
    expect(
      parseNotification({
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Google Pay",
        text: "You paid Re 1 to Rahul via UPI PIN",
        receivedAt: T0 + 1000,
      }),
    ).toMatchObject({
      type: "txn",
      upiApp: "gpay",
      amountPaise: 100,
      direction: "debit",
      payee: "Rahul",
    });

    // In-flight Processing state is ignored cleanly; subsequent Paid notification succeeds
    expect(
      parseNotification({
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Payment processing",
        text: "Processing payment of ₹1 to Rahul",
        receivedAt: T0 + 2000,
      }),
    ).toEqual({ type: "ignore", reason: "pending" });

    expect(
      parseNotification({
        packageName: "com.google.android.apps.nbu.paisa.user",
        title: "Paid ₹1 to Rahul",
        text: "UPI Ref: 512345678911",
        receivedAt: T0 + 5000,
      }),
    ).toMatchObject({
      type: "txn",
      upiApp: "gpay",
      amountPaise: 100,
      direction: "debit",
      payee: "Rahul",
      upiRef: "512345678911",
    });

    // Wrong UPI PIN OTP alert stays ignored
    expect(
      parseNotification({
        packageName: "com.phonepe.app",
        title: "Reset UPI PIN",
        text: "Use verification code 123456 to reset UPI PIN",
        receivedAt: T0 + 6000,
      }),
    ).toEqual({ type: "ignore", reason: "otp" });
  });
});
