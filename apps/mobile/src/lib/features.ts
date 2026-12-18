import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

export type DistributionFlavor = "sideload" | "play";

type NativeDistribution = {
  getDistributionFlavor?: () => string;
};

export function resolveDistributionFlavor(nativeFlavor?: string | null, envFlavor?: string): DistributionFlavor {
  const candidate = nativeFlavor ?? envFlavor;
  return candidate === "play" ? "play" : "sideload";
}

function readNativeFlavor(): string | null {
  if (Platform.OS !== "android") return null;
  try {
    return requireOptionalNativeModule<NativeDistribution>("KharchaSms")?.getDistributionFlavor?.() ?? null;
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
  /** Notification listener, OCR share, Goals, and Monthly recap remain post-beta. */
  notificationCapture: !IS_BETA,
  receiptShareOcr: !IS_BETA,
  csvExport: IS_SIDELOAD,
  goals: !IS_BETA,
  monthlyRecap: !IS_BETA,
  aiReceiptLookup: !IS_BETA,
  /** Beta Items tab surfaces Items & Categories; post-beta adds Shops & Apps. */
  itemExtraTabs: !IS_BETA,
  /** Beta Payments tab surfaces All & To tag; post-beta adds Tagged tab & extended presets. */
  paymentsExtendedTabs: !IS_BETA,
} as const;
