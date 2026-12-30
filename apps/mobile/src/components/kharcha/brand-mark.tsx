import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useThemeColors } from "@/components/ui/theme";

export const KHARCHA_RUPEE_VIEWBOX = "0 0 98 99";
export const KHARCHA_RUPEE_PATH =
  "M 15.07 0.00 L 89.60 0.00 L 81.48 14.00 L 62.40 14.00 C 64.18 16.42, 65.25 19.22, 66.33 22.00 L 90.24 22.00 L 81.51 37.00 L 67.16 37.00 C 64.49 51.01, 51.56 61.27, 37.76 63.15 L 74.14 93.75 L 74.14 98.89 L 53.38 98.89 L 11.89 63.25 L 11.89 50.00 L 28.50 50.00 C 37.17 49.60, 46.86 45.49, 50.36 37.00 L 6.96 37.00 L 15.69 22.00 L 48.26 22.00 C 45.83 17.73, 41.12 15.70, 36.75 14.00 L 6.95 14.00 Z";

/** Vector Kharcha geometric rupee mark matching `assets/images/brand/kharcha-rupee-mark.svg`. */
export function KharchaRupeeMark({ size = 56, color }: { size?: number; color?: string }) {
  const colors = useThemeColors();
  const fill = color ?? colors.neem;

  return (
    <Svg
      testID="kharcha-rupee-mark"
      accessible={false}
      width={size}
      height={size}
      viewBox={KHARCHA_RUPEE_VIEWBOX}
      fill="none"
    >
      <Path d={KHARCHA_RUPEE_PATH} fill={fill} />
    </Svg>
  );
}

/**
 * Theme-aware Kharcha mark for Lock, About, and illustration fallback placements.
 * Defaults to the bare rupee mark (`colors.neem` light / `colors.lime` dark via `useThemeColors`);
 * optional `"badge"` renders a rounded lime surface holding the `onLime` mark.
 */
export function KharchaMark({
  size = 56,
  variant = "mark",
}: {
  size?: number;
  variant?: "mark" | "badge";
}) {
  const colors = useThemeColors();

  if (variant === "badge") {
    return (
      <View
        testID="kharcha-mark-badge"
        accessible={false}
        className="items-center justify-center bg-lime"
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.24),
        }}
      >
        <KharchaRupeeMark size={Math.round(size * 0.56)} color={colors.onLime} />
      </View>
    );
  }

  return <KharchaRupeeMark size={size} color={colors.neem} />;
}
