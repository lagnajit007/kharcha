import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useThemeColors } from "./theme";

/** A single non-interactive backdrop, including the system bar inset. */
export function OverviewWash() {
  const colors = useThemeColors();
  const id = "wash" + useId().replace(/[^a-z0-9]/gi, "");
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { bottom: undefined, height: "42%" }]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={colors.overviewStart} />
            <Stop offset="58%" stopColor={colors.overviewMiddle} />
            <Stop offset="94%" stopColor={colors.canvas} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
