import receiptGate from "./receipt-gate.json";
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

export type DistributionFlavor = "sideload" | "play";

type NativeDistribution = {
  getDistributionFlavor?: () => string;
  getReceiptOcrEnabled?: () => boolean;
};

export function resolveDistributionFlavor(nativeFlavor?: string | null, envFlavor?: string): DistributionFlavor {
  const candidate = nativeFlavor ?? envFlavor;
  return candidate === "play" ? "play" : "sideload";
}

export function resolveReceiptShareOcr(nativeEnabled?: boolean | null, gateEnabled = receiptGate.enabled): boolean {
  return Boolean(gateEnabled || nativeEnabled === true);
}

function readNativeFlavor(): string | null {
  if (Platform.OS !== "android") return null;
  try {
    return requireOptionalNativeModule<NativeDistribution>("KharchaSms")?.getDistributionFlavor?.() ?? null;
  } catch {
    return null;
  }
}

function readNativeReceiptOcr(): boolean | null {
  if (Platform.OS !== "android") return null;
  try {
    return requireOptionalNativeModule<NativeDistribution>("KharchaSms")?.getReceiptOcrEnabled?.() ?? null;
  } catch {
    return null;
  }
}

export const DISTRIBUTION_FLAVOR: DistributionFlavor = resolveDistributionFlavor(
  readNativeFlavor(),
  process.env.EXPO_PUBLIC_DISTRIBUTION_FLAVOR,
);

export const IS_SIDELOAD = DISTRIBUTION_FLAVOR === "sideload";

/**
 * Central feature gating for the Kharcha Beta release.
 * Sideload builds enable optional local SMS capture and CSV export; Play builds keep them off
 * with SMS permissions stripped from the merged Android manifest.
 */
export const IS_BETA = true;

export const BETA_FEATURES = {
  /** Automatic bank SMS capture is enabled in sideload builds and stripped from Play builds. */
  smsCapture: IS_SIDELOAD,
  /** Gate capture independently of local insights. */
  notificationCapture: IS_SIDELOAD,
  receiptShareOcr: resolveReceiptShareOcr(readNativeReceiptOcr(), receiptGate.enabled),
  csvExport: IS_SIDELOAD,
  goals: true,
  monthlyRecap: true,
  aiReceiptLookup: !IS_BETA,
  /** Items, Categories, Shops and Apps. */
  itemExtraTabs: true,
} as const;
