import type { PaymentRow } from "@/db/repo";

// Only imported by the development studio. No repository or device identifiers.
export function studioPayments(now: number): PaymentRow[] {
  const names = [
    "Chai Corner",
    "Metro Market",
    "The Old City Bookshop and Stationery Collective",
    "Anaya",
    "Local Bakery",
    "City Transit",
  ];
  return Array.from({ length: 300 }, (_, i) => {
    const index = i % names.length;
    const amountPaise = [4560, 132400, 12345678901, 55000, 22000, 3500][index];
    const credit = index === 3;
    return {
      id: -(i + 1),
      shopName: names[index],
      shopId: null,
      merchant: null,
      amountPaise,
      occurredAt: now - i * 600000,
      direction: credit ? "credit" : "debit",
      kind: credit ? "refund" : "spend",
      status: index === 1 ? "untagged" : "tagged",
      rawPayee: null,
      rawUpiId: null,
      source: "manual",
      upiApp: "gpay",
      paidForName: null,
      settledAt: null,
      autoRuleId: null,
      note: null,
      upiRef: null,
      discountPaise: 0,
      accountLabel: null,
      linkedPaymentId: null,
      transferPeerId: null,
      lines:
        credit || index === 1
          ? []
          : [
              {
                id: -(i + 1),
                itemId: null,
                itemName: ["Tea", "", "Books", "", "Bread", "Bus"][index],
                qty: 1,
                amountPaise,
              },
            ],
    };
  });
}
