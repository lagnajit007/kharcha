import {BETA_FEATURES} from "@/lib/features";
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

export type PendingSharePayload = {
  text: string;
  hadImage: boolean;
  imagePath?: string;
  ocrError?: boolean;
};

type NativeShare = {
  consumePendingShare?: () => Promise<PendingSharePayload | null>;
  consumePendingShareText?: () => string | null;
  pickImageAndOcr?: () => Promise<PendingSharePayload | null>;
  listQaOcrFixtures?: () => Promise<string[]>;
  runOcrOnQaFixture?: (filename: string) => Promise<PendingSharePayload | null>;
  readCachedImageForAi?: (path: string) => Promise<{ base64: string; mimeType: string } | null>;
  readCachedImageBase64?: (path: string) => Promise<string | null>;
  clearCachedShareFile?: (path: string) => void;
  clearAllTransientData?: () => boolean;
  addListener(event: "onShareText", listener: (e: { text: string }) => void): { remove(): void };
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeShare>("KharchaSms") : null;

export const shareOcrAvailable = () =>
  BETA_FEATURES.receiptShareOcr && typeof native?.pickImageAndOcr === "function" && typeof native?.consumePendingShare === "function";

export async function consumePendingShare(): Promise<PendingSharePayload | null> {
  if (!BETA_FEATURES.receiptShareOcr) return null;
  if (native?.consumePendingShare) return native.consumePendingShare();
  const text = native?.consumePendingShareText?.() ?? null;
  return text ? { text, hadImage: false } : null;
}

export async function pickImageAndOcr(): Promise<PendingSharePayload | null> {
  if (!BETA_FEATURES.receiptShareOcr) return null;
  if (!native?.pickImageAndOcr) return null;
  return native.pickImageAndOcr();
}

export async function listQaOcrFixtures(): Promise<string[]> {
  if (!BETA_FEATURES.receiptShareOcr) return [];
  if (!native?.listQaOcrFixtures) return [];
  return native.listQaOcrFixtures();
}

export async function runOcrOnQaFixture(filename: string): Promise<PendingSharePayload | null> {
  if (!BETA_FEATURES.receiptShareOcr) return null;
  if (!native?.runOcrOnQaFixture) return null;
  return native.runOcrOnQaFixture(filename);
}

export async function readCachedImageForAi(path: string): Promise<{ base64: string; mimeType: string } | null> {
  if (!BETA_FEATURES.aiReceiptLookup || !BETA_FEATURES.receiptShareOcr || !path) return null;
  if (native?.readCachedImageForAi) return native.readCachedImageForAi(path);
  const base64 = native?.readCachedImageBase64 ? await native.readCachedImageBase64(path) : null;
  return base64 ? { base64, mimeType: "image/jpeg" } : null;
}

export async function readCachedImageBase64(path: string): Promise<string | null> {
  const payload = await readCachedImageForAi(path);
  return payload?.base64 ?? null;
}

export function clearCachedShareFile(path: string | null | undefined) {
  if (path) native?.clearCachedShareFile?.(path);
}

/** Clears cached shared receipt images, temporary backup share files, pending prompts, and notifications. */
export function clearAllTransientCaptureState(): boolean {
  try {
    return native?.clearAllTransientData?.() ?? true;
  } catch {
    return false;
  }
}

export const onShareText = (listener: (e: { text: string }) => void) =>
  BETA_FEATURES.receiptShareOcr && native ? native.addListener("onShareText", listener) : { remove() {} };
