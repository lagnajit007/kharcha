import { buildRecapImagePayload, buildRecapShareText } from "./recap-share";
import type { MonthlyRecap } from "@/db/repo";

const sampleRecap: MonthlyRecap = {
  monthOffset: 0,
  totalPaise: 1842000,
  prevTotalPaise: 1640000,
  paymentCount: 42,
  taggedCount: 38,
  deliveryHandlingPaise: 24500,
  topItems: [
    { id: 1, name: "Chai", categoryName: "Food & drinks", totalPaise: 54000, count: 18 },
    { id: 2, name: "Milk 500 ml", categoryName: "Groceries", totalPaise: 87000, count: 29 },
  ],
  topShop: { id: 1, name: "Zepto", totalPaise: 442000, count: 12 },
  topApp: { app: "gpay", totalPaise: 980000, count: 22 },
  biggestDrop: null,
  owedUnsettledPaise: 0,
  owedCount: 0,
  receivedPaise: 0,
};

describe("recap share helpers", () => {
  it("formats text summary with highlights and tagged ratio", () => {
    const text = buildRecapShareText(sampleRecap, "December 2026");
    expect(text).toContain("Kharcha — December 2026 recap");
    expect(text).toContain("42 payments, 90% tagged");
    expect(text).toContain("Top shop: Zepto");
    expect(text).toContain("Top UPI app: GPay");
  });

  it("builds PNG payload with top shop, top app, and top items", () => {
    const payload = buildRecapImagePayload(sampleRecap, "December 2026");
    expect(payload.title).toBe("Kharcha — December 2026 recap");
    expect(payload.statsLabel).toBe("42 payments · 90% tagged");
    expect(payload.highlights).toHaveLength(3);
    expect(payload.topItems.map((i) => i.name)).toEqual(["Chai", "Milk 500 ml"]);
  });
});
