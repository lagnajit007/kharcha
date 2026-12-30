import { Text, View } from "react-native";
import { KharchaRupeeMark } from "@/components/kharcha/brand-mark";
import { useThemeColors } from "@/components/ui/theme";

/** Theme-aware wordmark and optional compact Beta badge for header/about/error placement. */
export function BrandLockup({ showBadge = true }: { showBadge?: boolean }) {
  const colors = useThemeColors();

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={showBadge ? "Kharcha, Beta" : "Kharcha"}
      className="flex-row items-center gap-2"
    >
      <KharchaRupeeMark size={26} color={colors.neem} />
      <Text
        accessible={false}
        maxFontSizeMultiplier={1.4}
        className="font-sans-bold text-screen-title tracking-tight text-neem"
        style={{ color: colors.neem }}
      >
        Kharcha
      </Text>
      {showBadge ? (
        <View className="rounded-full bg-lime-soft px-2 py-1">
          <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-caption text-neem">
            BETA
          </Text>
        </View>
      ) : null}
    </View>
  );
}
