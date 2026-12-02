import { extractReceiptWithGemini, parseGeminiReceiptResponse, testGeminiApiKey } from "./ai-receipt";

describe("ai-receipt (optional Gemini fallback)", () => {
  it("parses Gemini JSON preserving exact line prices and separating fees & discounts", () => {
    const raw = `\`\`\`json
    {
      "shopName": "Zepto",
      "upiRef": "512345678901",
      "discountRupees": 20,
      "grandTotalRupees": 130,
      "lines": [
        { "name": "Milk", "qty": 2, "amountRupees": 120, "isFee": false },
        { "name": "Delivery fee", "qty": 1, "amountRupees": 30, "isFee": true }
      ]
    }
    \`\`\``;
    const parsed = parseGeminiReceiptResponse(raw);
    expect(parsed.shopName).toBe("Zepto");
    expect(parsed.upiRef).toBe("512345678901");
    expect(parsed.itemsSubtotalPaise).toBe(12000);
    expect(parsed.feesPaise).toBe(3000);
    expect(parsed.discountPaise).toBe(2000);
    expect(parsed.grandTotalPaise).toBe(13000);
    expect(parsed.discrepancyPaise).toBe(0);
  });

  it("does not enforce a rigid regex on API key validation and sends key via x-goog-api-key header", async () => {
    const origFetch = global.fetch;
    let seenUrl = "";
    let seenHeader = "";
    global.fetch = (async (url: string, init?: RequestInit) => {
      seenUrl = String(url);
      seenHeader = (init?.headers as Record<string, string>)["x-goog-api-key"] ?? "";
      return { ok: true, status: 200 } as Response;
    }) as typeof fetch;

    try {
      const res = await testGeminiApiKey("custom-nonstandard-token-123");
      expect(res).toEqual({ ok: true });
      expect(seenUrl).not.toContain("custom-nonstandard-token-123");
      expect(seenHeader).toBe("custom-nonstandard-token-123");

      global.fetch = (async () => ({ ok: false, status: 401 }) as Response) as typeof fetch;
      const rejected = await testGeminiApiKey("bad-token");
      expect(rejected).toMatchObject({ ok: false });
      expect((rejected as { offline?: boolean }).offline).toBeUndefined();
    } finally {
      global.fetch = origFetch;
    }
  });

  it("forwards custom imageMimeType alongside x-goog-api-key header", async () => {
    const origFetch = global.fetch;
    let seenBody = "";
    let seenHeader = "";
    global.fetch = (async (_url: string, init?: RequestInit) => {
      seenHeader = (init?.headers as Record<string, string>)["x-goog-api-key"] ?? "";
      seenBody = String(init?.body ?? "");
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ shopName: "Zepto", grandTotalRupees: 50, lines: [] }) }],
              },
            },
          ],
        }),
      } as Response;
    }) as typeof fetch;

    try {
      const parsed = await extractReceiptWithGemini({
        apiKey: "test-key",
        ocrText: "Zepto",
        imageBase64: "AAAA",
        imageMimeType: "image/png",
      });
      expect(seenHeader).toBe("test-key");
      expect(seenBody).toContain('"mimeType":"image/png"');
      expect(parsed.grandTotalPaise).toBe(5000);
    } finally {
      global.fetch = origFetch;
    }
  });
});
