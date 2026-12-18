import { useEffect, useState } from "react";
import { AccessibilityInfo, View, useColorScheme, useWindowDimensions } from "react-native";
import type { ViewStyle } from "react-native";
import { Image } from "expo-image";
import { KharchaMark } from "@/components/kharcha/brand-mark";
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

/** The app-owned transparent WebP illustration set. */
export const ILLUSTRATIONS = {
  welcomeLedger: {
    source: require("../../../assets/illustrations/welcome-ledger.webp"),
    aspectRatio: 400 / 357,
    description: "An open ledger with a rupee coin and a cup of chai.",
    intendedUse: "welcome onboarding",
  },
  privacyShield: {
    source: require("../../../assets/illustrations/privacy-shield.webp"),
    aspectRatio: 333 / 400,
    description: "A phone protected by a shield and a key.",
    intendedUse: "privacy onboarding",
  },
  appLockVault: {
    source: require("../../../assets/illustrations/app-lock-vault.webp"),
    aspectRatio: 400 / 341,
    description: "A small green vault with a payment card and receipt.",
    intendedUse: "app-lock onboarding",
  },
  heroCardChai: {
    source: require("../../../assets/illustrations/hero-card-chai.webp"),
    aspectRatio: 400 / 349,
    description: "A dark green card, lime rupee coin, receipt, and a cup of chai.",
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
    aspectRatio: 306 / 400,
    description: "A phone with a rupee speech bubble notification.",
    intendedUse: "Home empty state when no payments are recorded",
    maxWidth: 144,
    maxHeight: 168,
  },
  emptyPaymentsLedger: {
    source: require("../../../assets/illustrations/empty-payments-ledger.webp"),
    aspectRatio: 400 / 275,
    description: "An empty payment ledger with a rupee coin.",
    intendedUse: "Payments empty state before the first payment",
    maxWidth: 190,
    maxHeight: 132,
  },
  emptyItemsStack: {
    source: require("../../../assets/illustrations/empty-items-stack.webp"),
    aspectRatio: 400 / 388,
    description: "A stack of items representing purchases waiting to be tagged.",
    intendedUse: "Items insights empty state while tagged payments are insufficient",
    maxWidth: 152,
    maxHeight: 148,
  },
  searchNoResults: {
    source: require("../../../assets/illustrations/search-no-results.webp"),
    aspectRatio: 347 / 400,
    description: "A magnifying glass over an empty search tag.",
    intendedUse: "Payments search with no matching results",
    maxWidth: 126,
    maxHeight: 144,
  },
  unrecognisedInbox: {
    source: require("../../../assets/illustrations/unrecognised-inbox.webp"),
    aspectRatio: 391 / 400,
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
  const [failed, setFailed] = useState(false);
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
