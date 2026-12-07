import { useEffect, useState } from "react";
import { AccessibilityInfo, View, useColorScheme, useWindowDimensions } from "react-native";
import type { ViewStyle } from "react-native";
import { Image } from "expo-image";
import { cn } from "@/lib/utils";

function useReducedMotionFlag(): boolean {
  const [reduced, setReduced] = useState(false);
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

/** The app-owned subset of the supplied illustration set. Marketing-only assets stay outside mobile. */
export const ILLUSTRATIONS = {
  welcomeLedger: {
    source: require("../../../assets/images/illustrations/welcome-ledger.png"),
    aspectRatio: 753 / 678,
    description: "An open ledger with a rupee coin and a cup of chai.",
    intendedUse: "welcome onboarding",
  },
  privacyShield: {
    source: require("../../../assets/images/illustrations/privacy-shield.png"),
    aspectRatio: 559 / 661,
    description: "A phone protected by a shield and a key.",
    intendedUse: "privacy onboarding",
  },
  appLockVault: {
    source: require("../../../assets/images/illustrations/app-lock-vault.png"),
    aspectRatio: 610 / 527,
    description: "A small green vault with a payment card and receipt.",
    intendedUse: "app-lock onboarding",
  },
  emptyHomeSms: {
    source: require("../../../assets/images/illustrations/empty-home-sms.webp"),
    aspectRatio: 576 / 527,
    description: "A phone with a lime rupee coin, a cup of chai, and a receipt.",
    intendedUse: "Home empty state when no payments are recorded",
    maxWidth: 168,
    maxHeight: 154,
  },
  emptyPaymentsLedger: {
    source: require("../../../assets/images/illustrations/empty-payments-ledger.png"),
    aspectRatio: 194 / 134,
    description: "An empty payment ledger with a rupee coin.",
    intendedUse: "Payments empty state before the first payment",
    maxWidth: 190,
    maxHeight: 132,
  },
  emptyItemsStack: {
    source: require("../../../assets/images/illustrations/empty-items-stack.png"),
    aspectRatio: 149 / 144,
    description: "A stack of items representing purchases waiting to be tagged.",
    intendedUse: "Items insights empty state while tagged payments are insufficient",
    maxWidth: 152,
    maxHeight: 148,
  },
  searchNoResults: {
    source: require("../../../assets/images/illustrations/search-no-results.png"),
    aspectRatio: 125 / 144,
    description: "A magnifying glass over an empty search tag.",
    intendedUse: "Payments search with no matching results",
    maxWidth: 126,
    maxHeight: 144,
  },
  unrecognisedInbox: {
    source: require("../../../assets/images/illustrations/unrecognised-inbox.png"),
    aspectRatio: 141 / 144,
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

/** Renders a supplied transparent illustration using expo-image with 200 ms fade-in and adaptive ground shadow. */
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
  const scheme = useColorScheme();
  const reduced = useReducedMotionFlag();
  const [loaded, setLoaded] = useState(false);
  const illustration = ILLUSTRATIONS[id];
  const assetMaxWidth = "maxWidth" in illustration ? illustration.maxWidth : maxWidth;
  const assetMaxHeight = "maxHeight" in illustration ? illustration.maxHeight : maxHeight;
  const availableWidth = Math.min(assetMaxWidth, Math.max(windowWidth - 40, 0));
  // Yield space to the search description and actions when Android resizes for the keyboard.
  const availableHeight = Math.min(assetMaxHeight, Math.max(windowHeight * 0.28, 64));
  const width = Math.min(availableWidth, availableHeight * illustration.aspectRatio);
  const height = width / illustration.aspectRatio;
  const informative = accessibilityMode === "informative";
  const needsDarkPlate = scheme === "dark" && id === "emptyHomeSms";

  const imageContainer = (
    <View className="items-center">
      <View
        testID={`illustration-container-${id}`}
        className="items-center justify-center"
        style={[{ width, height }, style]}
      >
        {!loaded ? (
          <View
            style={{ width: Math.round(width * 0.7), height: Math.round(height * 0.7) }}
            className="absolute rounded-full bg-surface-muted opacity-70"
          />
        ) : null}
        <Image
          testID={`illustration-${id}`}
          source={illustration.source}
          contentFit="contain"
          resizeMode="contain"
          transition={reduced ? 0 : 200}
          onLoad={() => setLoaded(true)}
          accessible={informative}
          accessibilityRole={informative ? "image" : undefined}
          accessibilityLabel={informative ? illustration.description : undefined}
          accessibilityElementsHidden={!informative}
          importantForAccessibility={informative ? "auto" : "no-hide-descendants"}
          style={{ width: "100%", height: "100%" }}
        />
      </View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: Math.round(width * 0.56), height: 10 }}
        className="mt-1 rounded-full bg-text/10"
      />
    </View>
  );

  if (!needsDarkPlate) return imageContainer;

  // Flat surface container lifts the dark-green phone artwork cleanly off dark canvas (#0C110E).
  return (
    <View className={cn("items-center justify-center rounded-card border border-border bg-surface-muted px-4 py-3")}>
      {imageContainer}
    </View>
  );
}

/** Convenience wrapper matching `<Illustration name size />` (§4). */
export function Illustration({ name, size = 144 }: { name: IllustrationId; size?: number }) {
  return <IllustrationView id={name} maxWidth={size} maxHeight={size} accessibilityMode="decorative" />;
}
