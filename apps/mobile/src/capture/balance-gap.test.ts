import { computeBalanceGap } from "./balance-gap";

describe("Spec 05 missing-payment balance-gap detector", () => {
  it("flags an unexplained balance drop after accounting for captured debits and credits", () => {
    // Previous balance after txn1 = Rs 5,000.00 (500_000 p).
    // Later SMS shows debit txn2 of Rs 200.00 (20_000 p) with Avl Bal Rs 4,300.00 (430_000 p).
    // Expected balance = 500_000 - 20_000 = 480_000 p -> Rs 500.00 (50_000 p) unexplained!
    const gap = computeBalanceGap({
      prevBalancePaise: 500_000,
      newBalancePaise: 430_000,
      capturedDebitPaiseBetween: 20_000,
      capturedCreditPaiseBetween: 0,
    });
    expect(gap).toBe(50_000);
  });

  it("ignores normal balance progression when captured transactions explain the drop", () => {
    const gap = computeBalanceGap({
      prevBalancePaise: 500_000,
      newBalancePaise: 430_000,
      capturedDebitPaiseBetween: 70_000,
      capturedCreditPaiseBetween: 0,
    });
    expect(gap).toBe(0);
  });

  it("accounts for incoming credits between balance messages without false positives", () => {
    const gap = computeBalanceGap({
      prevBalancePaise: 100_000,
      newBalancePaise: 250_000,
      capturedDebitPaiseBetween: 50_000,
      capturedCreditPaiseBetween: 200_000,
    });
    expect(gap).toBe(0);
  });
});
