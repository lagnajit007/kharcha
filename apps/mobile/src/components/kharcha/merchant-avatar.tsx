import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { merchantAvatar } from "@/lib/merchant";
import { getBundledBrand } from "@/merchants/bundled";
import type { MerchantPresentation } from "@/merchants/types";
import { Store } from "@/components/ui/icons";
import { Text, cn } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

/**
 * Reusable MerchantAvatar (DESIGN_RULES §9, Merchant Spec §7). Pure presentation component:
 * 1. Verified cached logo -> 2. Verified bundled brand badge -> 3. Deterministic initial avatar ->
 * 4. Neutral fallback icon when name is unavailable.
 */
export function MerchantAvatar({
  merchant,
  shopId = null,
  displayName = null,
  size = 40,
  untagged = false,
}: {
  merchant?: MerchantPresentation | null;
  shopId?: number | null;
  displayName?: string | null;
  size?: number;
  untagged?: boolean;
}) {
  const colors = useThemeColors();
  const resolvedId = merchant?.shopId ?? shopId;
  const resolvedName = merchant?.displayName ?? displayName;
  const logoUri = merchant?.logoUri ?? null;
  const bundled = getBundledBrand(merchant?.bundledKey);
  const [imgFailed, setImgFailed] = useState(false);
  const [prevUri, setPrevUri] = useState<string | null>(logoUri);

  if (prevUri !== logoUri) {
    setPrevUri(logoUri);
    setImgFailed(false);
  }

  const avatar = merchantAvatar(resolvedId, resolvedName);
  const hasName = Boolean(resolvedName?.trim());
  const showRemote = Boolean(logoUri) && !imgFailed;

  return (
    <View style={{ width: size, height: size }} className="relative shrink-0">
      <View
        style={{ width: size, height: size }}
        className={cn(
          "items-center justify-center overflow-hidden rounded-full",
          showRemote ? "border border-border bg-surface" : bundled ? "" : avatar.tone,
        )}
      >
        {showRemote ? (
          <Image
            source={{ uri: logoUri!, cacheKey: merchant?.cacheKey ?? logoUri! }}
            cachePolicy="disk"
            contentFit="cover"
            transition={150}
            style={{ width: size, height: size }}
            accessibilityLabel={`${avatar.label} logo`}
            onError={() => setImgFailed(true)}
          />
        ) : bundled ? (
          <View
            style={{ width: size, height: size, backgroundColor: bundled.accentHex }}
            className="items-center justify-center"
            accessibilityLabel={`${bundled.displayName} badge`}
          >
            <Text
              variant="label"
              maxFontSizeMultiplier={1.15}
              style={{ color: isLightHex(bundled.accentHex) ? colors.onLight : colors.onDark }}
              className="font-sans-heavy"
            >
              {bundled.monogram}
            </Text>
          </View>
        ) : hasName ? (
          <Text variant="label" maxFontSizeMultiplier={1.15} className="font-sans-bold text-text">
            {avatar.initials}
          </Text>
        ) : (
          <Store size={Math.round(size * 0.45)} className="text-text-muted" />
        )}
      </View>
      {untagged && (
        <View className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-haldi" />
      )}
    </View>
  );
}
