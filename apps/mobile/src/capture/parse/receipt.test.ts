import { parseReceiptText } from "./receipt";

describe("parseReceiptText (Phase D)", () => {
  it("parses Zepto/Blinkit order summaries with quantities, delivery fee, discount & grand total", () => {
    const raw = `
      Zepto Order Summary
      2 x Amul Taaza Milk 500ml ₹54
      Brown Bread x 1 ₹45
      Delivery fee ₹25
      Coupon Discount -₹15
      Grand Total ₹109
    `;
    const r = parseReceiptText(raw);
    expect(r.shopName).toBe("Zepto");
    expect(r.totalPaise).toBe(10900);
    expect(r.lines.map((l) => [l.name, l.qty])).toEqual([
      ["Amul Taaza Milk 500ml", 2],
      ["Brown Bread", 1],
      ["Delivery fee", 1],
    ]);
    const sum = r.lines.reduce((s, l) => s + l.amountPaise, 0);
    expect(sum).toBe(10900);
  });

  it("extracts merchant and UTR from shared UPI confirmation text", () => {
    const raw = "Paid ₹240 to Swiggy Instamart. UPI Ref: 512345678901";
    const r = parseReceiptText(raw);
    expect(r.shopName).toBe("Swiggy Instamart");
    expect(r.totalPaise).toBe(24000);
    expect(r.upiRef).toBe("512345678901");
  });
});
