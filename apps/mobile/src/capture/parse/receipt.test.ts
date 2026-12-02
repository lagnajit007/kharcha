import { parseReceiptText } from "./receipt";

describe("parseReceiptText (Phase D financial accuracy & Hindi OCR)", () => {
  it("preserves verbatim item prices and reports subtotal, fees, discounts, and discrepancy separately", () => {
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
    expect(r.lines).toEqual([
      { name: "Amul Taaza Milk 500ml", qty: 2, amountPaise: 5400, isFee: false },
      { name: "Brown Bread", qty: 1, amountPaise: 4500, isFee: false },
    ]);
    expect(r.feeLines).toEqual([{ name: "Delivery fee", qty: 1, amountPaise: 2500, isFee: true }]);
    expect(r.itemsSubtotalPaise).toBe(9900);
    expect(r.feesPaise).toBe(2500);
    expect(r.discountPaise).toBe(1500);
    expect(r.grandTotalPaise).toBe(10900);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("highlights discrepancy instead of rescaling item amounts", () => {
    const raw = `
      Blinkit
      Eggs ₹80
      Grand Total ₹100
    `;
    const r = parseReceiptText(raw);
    expect(r.lines[0].amountPaise).toBe(8000); // preserved verbatim
    expect(r.grandTotalPaise).toBe(10000);
    expect(r.discrepancyPaise).toBe(2000);
  });

  it("supports Devanagari numerals and Hindi totals", () => {
    const raw = `
      चाय ₹२०
      डिलीवरी शुल्क ₹१०
      कुल भुगतान ₹३०
    `;
    const r = parseReceiptText(raw);
    expect(r.itemsSubtotalPaise).toBe(2000);
    expect(r.feesPaise).toBe(1000);
    expect(r.grandTotalPaise).toBe(3000);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("extracts merchant and UTR from shared UPI confirmation text", () => {
    const raw = "Paid ₹240 to Swiggy Instamart. UPI Ref: 512345678901";
    const r = parseReceiptText(raw);
    expect(r.shopName).toBe("Swiggy Instamart");
    expect(r.grandTotalPaise).toBe(24000);
    expect(r.upiRef).toBe("512345678901");
  });
});
