import { RECEIPT_PARSER_VERSION, parseReceiptText } from "./receipt";

describe("parseReceiptText (Step 4 versioned platform templates, paise accuracy & Hindi OCR)", () => {
  it("uses Zepto v1 template and preserves verbatim item prices, fees, discounts, and zero discrepancy", () => {
    const raw = `
      Zepto Order Summary
      2 x Amul Taaza Milk 500ml ₹54
      Brown Bread x 1 ₹45
      Delivery fee ₹25
      Coupon Discount -₹15
      Grand Total ₹109
    `;
    const r = parseReceiptText(raw);
    expect(RECEIPT_PARSER_VERSION).toBeGreaterThanOrEqual(2);
    expect(r.templateId).toBe("zepto");
    expect(r.templateVersion).toBe("zepto-v1");
    expect(r.shopName).toBe("Zepto");
    expect(r.lines).toEqual([
      { name: "Amul Taaza Milk 500ml", qty: 2, amountPaise: 5400, isFee: false },
      { name: "Brown Bread", qty: 1, amountPaise: 4500, isFee: false },
    ]);
    expect(r.feeLines).toEqual([{ name: "Delivery fee", qty: 1, amountPaise: 2500, isFee: true }]);
    expect(r.itemsSubtotalPaise).toBe(9900);
    expect(r.deliveryHandlingPaise).toBe(2500);
    expect(r.feesPaise).toBe(2500);
    expect(r.discountPaise).toBe(1500);
    expect(r.refundPaise).toBe(0);
    expect(r.grandTotalPaise).toBe(10900);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("parses Zepto multi-line OCR with handling fee, free cash, and exact paise reconciliation", () => {
    const raw = `
      Zepto
      Delivered in 10 mins
      Farm Fresh Eggs
      2 x ₹35  ₹70.50
      Whole Wheat Atta 5kg
      ₹249
      Handling Charge ₹5
      Small Cart Fee ₹15
      Free Cash -₹20
      To Pay ₹319.50
    `;
    const r = parseReceiptText(raw);
    expect(r.templateVersion).toBe("zepto-v1");
    expect(r.lines).toEqual([
      { name: "Farm Fresh Eggs", qty: 2, amountPaise: 7050, isFee: false },
      { name: "Whole Wheat Atta 5kg", qty: 1, amountPaise: 24900, isFee: false },
    ]);
    expect(r.deliveryHandlingPaise).toBe(2000);
    expect(r.discountPaise).toBe(2000);
    expect(r.grandTotalPaise).toBe(31950);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("parses Blinkit v1 with MRP strike price, surge charge, tip, and Blinkit Cash", () => {
    const raw = `
      Blinkit
      Arrived in 9 mins
      Amul Butter 100g  ₹60  ₹56
      Bananas (2)  ₹40
      Handling charge ₹4
      Surge charge ₹15
      Tip your delivery partner ₹10
      Blinkit cash -₹15
      Total bill ₹110
    `;
    const r = parseReceiptText(raw);
    expect(r.templateId).toBe("blinkit");
    expect(r.templateVersion).toBe("blinkit-v1");
    expect(r.shopName).toBe("Blinkit");
    expect(r.lines).toEqual([
      { name: "Amul Butter 100g", qty: 1, amountPaise: 5600, isFee: false },
      { name: "Bananas", qty: 2, amountPaise: 4000, isFee: false },
    ]);
    expect(r.deliveryHandlingPaise).toBe(1900);
    expect(r.tipPaise).toBe(1000);
    expect(r.feesPaise).toBe(2900);
    expect(r.discountPaise).toBe(1500);
    expect(r.grandTotalPaise).toBe(11000);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("parses Swiggy Instamart v1 separately from Swiggy food delivery", () => {
    const raw = `
      Swiggy Instamart
      Order #998877
      2 x Curd 400g ₹68
      Coriander Bunch ₹12
      Handling Fee ₹7
      Delivery Partner Fee ₹16
      Partner Tip ₹20
      Swiggy Money -₹23
      To Pay ₹100
    `;
    const r = parseReceiptText(raw);
    expect(r.templateId).toBe("instamart");
    expect(r.templateVersion).toBe("instamart-v1");
    expect(r.shopName).toBe("Swiggy Instamart");
    expect(r.itemsSubtotalPaise).toBe(8000);
    expect(r.deliveryHandlingPaise).toBe(2300);
    expect(r.tipPaise).toBe(2000);
    expect(r.discountPaise).toBe(2300);
    expect(r.grandTotalPaise).toBe(10000);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("parses Swiggy v1 food order with packaging, platform fee, GST, tip, and refund", () => {
    const raw = `
      Swiggy
      Bill Details
      1 x Masala Dosa ₹120
      Filter Coffee x 2 ₹80
      Item Total ₹200
      Restaurant Packaging Charges ₹18
      Platform Fee ₹6
      Delivery Fee ₹0
      GST and Restaurant Charges ₹10
      Delivery Tip ₹15
      Item unavailable refund -₹40
      Grand Total ₹209
    `;
    const r = parseReceiptText(raw);
    expect(r.templateId).toBe("swiggy");
    expect(r.templateVersion).toBe("swiggy-v1");
    expect(r.shopName).toBe("Swiggy");
    expect(r.statedSubtotalPaise).toBe(20000);
    expect(r.itemsSubtotalPaise).toBe(20000);
    expect(r.deliveryHandlingPaise).toBe(2400);
    expect(r.taxPaise).toBe(1000);
    expect(r.tipPaise).toBe(1500);
    expect(r.refundPaise).toBe(4000);
    expect(r.grandTotalPaise).toBe(20900);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("parses Zomato v1 with taxes, packaging, tip, promo, and UTR", () => {
    const raw = `
      Zomato Order Summary
      1 x Paneer Roll ₹180
      Restaurant Packaging ₹15
      Platform fee ₹7
      Delivery partner fee ₹28
      Taxes & Charges ₹12.50
      Tip ₹20
      Zomato Gold -₹30
      Grand Total ₹232.50
      UTR 512345678999
    `;
    const r = parseReceiptText(raw);
    expect(r.templateId).toBe("zomato");
    expect(r.templateVersion).toBe("zomato-v1");
    expect(r.shopName).toBe("Zomato");
    expect(r.upiRef).toBe("512345678999");
    expect(r.itemsSubtotalPaise).toBe(18000);
    expect(r.deliveryHandlingPaise).toBe(5000);
    expect(r.taxPaise).toBe(1250);
    expect(r.tipPaise).toBe(2000);
    expect(r.discountPaise).toBe(3000);
    expect(r.grandTotalPaise).toBe(23250);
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

  it("supports Devanagari numerals and Hindi totals, fees, and discounts", () => {
    const raw = `
      चाय ₹२०
      डिलीवरी शुल्क ₹१०
      छूट -₹५
      कुल भुगतान ₹२५
    `;
    const r = parseReceiptText(raw);
    expect(r.templateId).toBe("generic");
    expect(r.itemsSubtotalPaise).toBe(2000);
    expect(r.deliveryHandlingPaise).toBe(1000);
    expect(r.feesPaise).toBe(1000);
    expect(r.discountPaise).toBe(500);
    expect(r.grandTotalPaise).toBe(2500);
    expect(r.discrepancyPaise).toBe(0);
  });

  it("extracts merchant and UTR from shared UPI confirmation text and standalone refunds", () => {
    const raw = "Paid ₹240 to Swiggy Instamart. UPI Ref: 512345678901";
    const r = parseReceiptText(raw);
    expect(r.shopName).toBe("Swiggy Instamart");
    expect(r.grandTotalPaise).toBe(24000);
    expect(r.upiRef).toBe("512345678901");

    const refundOnly = parseReceiptText("Swiggy\nWallet refund ₹125");
    expect(refundOnly.refundPaise).toBe(12500);
    expect(refundOnly.grandTotalPaise).toBe(12500);
    expect(refundOnly.discrepancyPaise).toBe(0);
  });
});
