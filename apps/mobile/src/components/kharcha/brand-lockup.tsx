import { Image, Text, View, useColorScheme } from "react-native";

const LOGO_LIGHT = require("../../../assets/images/brand/kharcha-logo-light.png");
const LOGO_DARK = require("../../../assets/images/brand/kharcha-logo-dark.png");

/** Theme-aware wordmark and a compact Beta badge for the primary app header. */
export function BrandLockup() {
  const scheme = useColorScheme();
  const isDark = scheme === "dark";

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Kharcha, Beta"
      className="flex-row items-center gap-2"
    >
      <Image
        accessible={false}
        source={isDark ? LOGO_DARK : LOGO_LIGHT}
        resizeMode="contain"
        style={{ width: 104, height: 34 }}
      />
      <View className="rounded-full bg-lime-soft px-2 py-1">
        <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-caption text-neem">
          BETA
        </Text>
      </View>
    </View>
  );
}
