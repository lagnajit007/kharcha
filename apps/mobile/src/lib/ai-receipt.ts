import * as SecureStore from "expo-secure-store";
import { classifyFeeKind, selectReceiptTemplate, type ParsedReceipt, type ReceiptLine } from "@/capture/parse/receipt";

/**
 * Optional own-key Gemini receipt fallback (PRD D5).
 * Disabled by default. The API key lives exclusively in Android Keystore via `expo-secure-store`,
 * is never written to SQLite or backups, and is only retrieved into memory and sent in the
 * `x-goog-api-key` header when the user explicitly taps to use Gemini.
 */
export const GEMINI_KEY_STORE_NAME = "kharcha.gemini.apiKey";
export const AI_RECEIPT_ENABLED_KEY = "ai.receipt.enabled";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const GEMINI_MODEL = "gemini-2.5-flash";

export async function readGeminiApiKey(): Promise<string | null> {
  if (!__DEV__) return null;
  return SecureStore.getItemAsync(GEMINI_KEY_STORE_NAME);
}

export async function saveGeminiApiKey(rawKey: string): Promise<void> {
  if (!__DEV__) throw new Error("AI receipt fallback isn't included in this Kharcha release");
  const key = rawKey.trim();
  if (!key) throw new Error("Enter your Gemini API key");
  await SecureStore.setItemAsync(GEMINI_KEY_STORE_NAME, key, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function deleteGeminiApiKey(): Promise<void> {
  await SecureStore.deleteItemAsync(GEMINI_KEY_STORE_NAME);
}

export async function testGeminiApiKey(
  rawKey: string,
): Promise<{ ok: true } | { ok: false; offline?: boolean; error: string }> {
  if (!__DEV__) return { ok: false, error: "AI receipt fallback isn't included in this Kharcha release" };
  const key = rawKey.trim();
  if (!key) return { ok: false, error: "Enter a key first" };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 10_000);
  try {
    const res = await fetch(`${GEMINI_BASE}/models?pageSize=1`, {
      method: "GET",
      headers: { "x-goog-api-key": key },
      signal: ac.signal,
    });
    if (res.ok) return { ok: true };
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return { ok: false, error: "Key was rejected by Google AI Studio. Check the key and permissions." };
    }
    return { ok: false, error: `Verification returned status ${res.status}` };
  } catch {
    return { ok: false, offline: true, error: "Could not reach Google to test right now." };
  } finally {
    clearTimeout(timer);
  }
}

type RawGeminiReceipt = {
  shopName?: string | null;
  upiRef?: string | null;
  subtotalRupees?: number | null;
  discountRupees?: number | null;
  grandTotalRupees?: number | null;
  lines?: { name?: string; qty?: number; amountRupees?: number; isFee?: boolean }[];
};

const rupeesToPaise = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : 0;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

/** Parses structured JSON from Gemini without scaling item prices. */
export function parseGeminiReceiptResponse(rawJsonText: string): ParsedReceipt {
  const cleaned = rawJsonText.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  const data = JSON.parse(cleaned) as RawGeminiReceipt;

  const lines: ReceiptLine[] = [];
  const feeLines: ReceiptLine[] = [];
  for (const row of data.lines ?? []) {
    const name = typeof row.name === "string" ? row.name.trim().slice(0, 60) : "";
    const amountPaise = rupeesToPaise(row.amountRupees);
    const qty = typeof row.qty === "number" && row.qty > 0 ? Math.round(row.qty) : 1;
    if (!name || amountPaise <= 0) continue;
    if (row.isFee) feeLines.push({ name, qty, amountPaise, isFee: true });
    else lines.push({ name, qty, amountPaise, isFee: false });
  }

  const itemsSubtotalPaise = lines.reduce((s, l) => s + l.amountPaise, 0);
  let deliveryHandlingPaise = 0;
  let taxPaise = 0;
  let tipPaise = 0;
  for (const f of feeLines) {
    const kind = classifyFeeKind(f.name);
    if (kind === "tip") tipPaise += f.amountPaise;
    else if (kind === "tax") taxPaise += f.amountPaise;
    else deliveryHandlingPaise += f.amountPaise;
  }
  const feesPaise = feeLines.reduce((s, l) => s + l.amountPaise, 0);
  const discountPaise = rupeesToPaise(data.discountRupees);
  const statedSubtotalPaise = rupeesToPaise(data.subtotalRupees) || null;
  const explicitTotal = rupeesToPaise(data.grandTotalRupees) || null;
  const net = Math.max(0, itemsSubtotalPaise + feesPaise - discountPaise);
  const grandTotalPaise = explicitTotal ?? (net > 0 ? net : null);
  const hasBreakdown = lines.length > 0 || feeLines.length > 0;
  const discrepancyPaise = explicitTotal !== null && hasBreakdown ? explicitTotal - net : 0;
  const shopName = typeof data.shopName === "string" && data.shopName.trim() ? data.shopName.trim() : null;
  const template = selectReceiptTemplate(shopName ?? "");

  return {
    templateId: template.id,
    templateVersion: template.version,
    shopName,
    upiRef: typeof data.upiRef === "string" && /^\d{12}$/.test(data.upiRef.trim()) ? data.upiRef.trim() : null,
    lines,
    feeLines,
    statedSubtotalPaise,
    itemsSubtotalPaise,
    deliveryHandlingPaise,
    taxPaise,
    tipPaise,
    feesPaise,
    discountPaise,
    refundPaise: 0,
    grandTotalPaise,
    hasExplicitTotal: explicitTotal !== null,
    discrepancyPaise,
  };
}

export async function extractReceiptWithGemini(opts: {
  apiKey: string;
  ocrText: string;
  imageBase64?: string | null;
  imageMimeType?: string | null;
}): Promise<ParsedReceipt> {
  if (!__DEV__) throw new Error("AI receipt fallback isn't included in this Kharcha release");
  const key = opts.apiKey.trim();
  if (!key) throw new Error("Add your Gemini API key in Settings first");

  const prompt =
    "Extract this Indian receipt or UPI order summary into JSON ONLY with keys: " +
    "shopName (string|null), upiRef (12-digit string|null), subtotalRupees (number|null), " +
    "discountRupees (number|null), grandTotalRupees (number|null), and lines (array of {name, qty, amountRupees, isFee}). " +
    "Preserve exact prices shown on the receipt; do not rescale amounts.";

  const parts: Record<string, unknown>[] = [{ text: `${prompt}\n\n${opts.ocrText}`.trim() }];
  if (opts.imageBase64) {
    parts.push({ inlineData: { mimeType: opts.imageMimeType ?? "image/jpeg", data: opts.imageBase64 } });
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15_000);
  try {
    const res = await fetch(`${GEMINI_BASE}/models/${GEMINI_MODEL}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0 },
      }),
      signal: ac.signal,
    });
    if (!res.ok) {
      throw new Error(
        res.status === 401 || res.status === 403
          ? "Gemini rejected the API key"
          : res.status === 429
            ? "Gemini rate limit reached. Try again in a moment."
            : `Gemini returned status ${res.status}`,
      );
    }
    const payload = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Gemini returned no receipt data");
    return parseGeminiReceiptResponse(text);
  } finally {
    clearTimeout(timer);
  }
}
