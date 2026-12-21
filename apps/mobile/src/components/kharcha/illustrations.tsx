import { useEffect, useState } from "react";
import { AccessibilityInfo, View, useWindowDimensions } from "react-native";
import type { ViewStyle } from "react-native";
import { Image } from "expo-image";
import { KharchaMark } from "@/components/kharcha/brand-mark";

function useReducedMotionFlag(): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((val) => {
        if (active) setReduced(Boolean(val));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (val) => {
      if (active) setReduced(Boolean(val));
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

/** The app-owned transparent WebP illustration set. */
export const ILLUSTRATIONS = {
  welcomeLedger: {
    source: require("../../../assets/illustrations/welcome-ledger.webp"),
    aspectRatio: 753 / 678,
    description: "An open ledger with a bookmark and coins.",
    intendedUse: "welcome onboarding",
  },
  privacyShield: {
    source: require("../../../assets/illustrations/privacy-shield.webp"),
    aspectRatio: 559 / 661,
    description: "A phone protected by a shield and a key.",
    intendedUse: "privacy onboarding",
  },
  appLockVault: {
    source: require("../../../assets/illustrations/app-lock-vault.webp"),
    aspectRatio: 610 / 527,
    description: "A small green vault with a payment card and receipt.",
    intendedUse: "app-lock onboarding",
  },
  heroCardChai: {
    source: require("../../../assets/illustrations/hero-card-chai.webp"),
    aspectRatio: 1024 / 894,
    description: "A green card with a coin, a receipt and a cup of chai.",
    intendedUse: "Monthly recap header",
    maxWidth: 160,
    maxHeight: 140,
  },
  phoneChaiReceipt: {
    source: require("../../../assets/illustrations/phone-chai-receipt.webp"),
    aspectRatio: 400 / 335,
    description: "A phone with a lime rupee coin, a cup of chai, and a receipt.",
    intendedUse: "Home card and receipt overview",
    maxWidth: 168,
    maxHeight: 144,
  },
  emptyHomeSms: {
    source: require("../../../assets/illustrations/empty-home-sms.webp"),
    aspectRatio: 783 / 1024,
    description: "A phone with a rupee speech bubble notification.",
    intendedUse: "Home empty state when no payments are recorded",
    maxWidth: 144,
    maxHeight: 160,
  },
  emptyPaymentsLedger: {
    source: require("../../../assets/illustrations/empty-payments-ledger.webp"),
    aspectRatio: 1024 / 705,
    description: "An empty payment ledger with a rupee coin.",
    intendedUse: "Payments empty state before the first payment",
    maxWidth: 160,
    maxHeight: 160,
  },
  emptyItemsStack: {
    source: require("../../../assets/illustrations/empty-items-stack.webp"),
    aspectRatio: 1024 / 992,
    description: "A stack of items representing purchases waiting to be tagged.",
    intendedUse: "Items insights empty state while tagged payments are insufficient",
    maxWidth: 152,
    maxHeight: 148,
  },
  searchNoResults: {
    source: require("../../../assets/illustrations/search-no-results.webp"),
    aspectRatio: 888 / 1024,
    description: "A magnifying glass over an empty search tag.",
    intendedUse: "Payments search with no matching results",
    maxWidth: 112,
    maxHeight: 112,
  },
  unrecognisedInbox: {
    source: require("../../../assets/illustrations/unrecognised-inbox.webp"),
    aspectRatio: 1002 / 1024,
    description: "An inbox with a checked shield, with no messages needing review.",
    intendedUse: "Unrecognised messages empty state",
    maxWidth: 144,
    maxHeight: 146,
  },
  itemsLocked: {
    source: require("../../../assets/illustrations/items-locked.webp"),
    aspectRatio: 1,
    description: "Five rounded tag blocks with the first lit lime and a small padlock charm.",
    intendedUse: "Items locked preview while tagged payments are under 5",
    maxWidth: 144,
    maxHeight: 144,
  },
  owedEmpty: {
    source: require("../../../assets/illustrations/owed-empty.webp"),
    aspectRatio: 1,
    description: "Two coins connected by a lime ribbon.",
    intendedUse: "Empty owed-to-me state",
    maxWidth: 144,
    maxHeight: 144,
  },
  genericError: {
    source: require("../../../assets/illustrations/generic-error.webp"),
    aspectRatio: 1,
    description: "A receipt with a torn corner and a lime curl.",
    intendedUse: "Generic recoverable error state",
    maxWidth: 144,
    maxHeight: 144,
  },
} as const;

export type IllustrationId = keyof typeof ILLUSTRATIONS;

/** Renders a supplied transparent illustration using expo-image with 200 ms fade-in. */
export function IllustrationView({
  id,
  accessibilityMode = "informative",
  maxWidth = 360,
  maxHeight = 300,
  style,
}: {
  id: IllustrationId;
  accessibilityMode?: "informative" | "decorative";
  maxWidth?: number;
  maxHeight?: number;
  style?: ViewStyle;
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const reduced = useReducedMotionFlag();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const illustration = ILLUSTRATIONS[id];
  const assetMaxWidth = "maxWidth" in illustration ? Math.min(maxWidth, illustration.maxWidth) : maxWidth;
  const assetMaxHeight = "maxHeight" in illustration ? Math.min(maxHeight, illustration.maxHeight) : maxHeight;
  const availableWidth = Math.min(assetMaxWidth, Math.max(windowWidth - 40, 0));
  // Yield space to the search description and actions when Android resizes for the keyboard.
  const availableHeight = Math.min(assetMaxHeight, Math.max(windowHeight * 0.28, 64));
  const width = Math.min(availableWidth, availableHeight * illustration.aspectRatio);
  const height = width / illustration.aspectRatio;
  const informative = accessibilityMode === "informative";
  return (
    <View
      testID={`illustration-container-${id}`}
      className="items-center justify-center"
      style={[{ width, height }, style]}
    >
      {!loaded && !failed ? (
        <View
          style={{ width: Math.round(width * 0.7), height: Math.round(height * 0.7) }}
          className="absolute rounded-full bg-surface-muted opacity-70"
        />
      ) : null}
      {failed ? (
        <View className="h-20 w-20 items-center justify-center rounded-full bg-surface-muted">
          <KharchaMark size={40} />
        </View>
      ) : (
        <Image
          testID={`illustration-${id}`}
          source={illustration.source}
          contentFit="contain"
          resizeMode="contain"
          transition={reduced ? 0 : 200}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          accessible={informative}
          accessibilityRole={informative ? "image" : undefined}
          accessibilityLabel={informative ? illustration.description : undefined}
          accessibilityElementsHidden={!informative}
          importantForAccessibility={informative ? "auto" : "no-hide-descendants"}
          style={{ width: "100%", height: "100%" }}
        />
      )}
    </View>
  );
}

/** Convenience wrapper matching `<Illustration name size />` (§4). */
export function Illustration({ name, size = 144 }: { name: IllustrationId; size?: number }) {
  return <IllustrationView id={name} key={name} maxWidth={size} maxHeight={size} accessibilityMode="decorative" />;
}
