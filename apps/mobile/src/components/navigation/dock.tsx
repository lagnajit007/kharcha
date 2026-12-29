import {PressableSpring} from "../ui/PressableSpring";
import { createContext, useEffect, useId, useState } from "react";
import { Platform, StyleSheet, ToastAndroid, View, useWindowDimensions, I18nManager } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { useSharedValue, useAnimatedStyle } from "react-native-reanimated";
import { dimensions as d, THEME_COLORS, useThemeColors } from "../ui/theme";
import { causalTiming, MOTION, useMotionEnabled } from "../ui/motion";
import { KharchaAnimatedIcon } from "../ui/animated-icon";

export const FilterVisibility = createContext<(visible: boolean) => void>(() => {});
const labels = ["Home", "Payments", "Items"];
const activeWeight = 1.18;
const icons = ["House", "ReceiptText", "LayoutGrid"] as const;
function dockHeight(fontScale: number) {
  return d.nav + Math.ceil(d.navLabelLine * Math.max(0, fontScale - 1));
}
export function useDockPadding() {
  const { fontScale } = useWindowDimensions();
  return useSafeAreaInsets().bottom + dockHeight(fontScale) + 2 * d.clearance;
}

/**
 * Smooth, zero-jank bottom fade behind the floating capsule dock so scrolling items soften
 * gently into the canvas instead of clipping against a hard edge (light & dark aware).
 */
export function DockFade() {
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const bottom = useSafeAreaInsets().bottom;
  const height = bottom + dockHeight(fontScale) + 2 * d.clearance + 24;
  const id = "dockfade" + useId().replace(/[^a-z0-9]/gi, "");
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { top: undefined, height }]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={colors.canvas} stopOpacity={0} />
            <Stop offset="42%" stopColor={colors.canvas} stopOpacity={0.72} />
            <Stop offset="78%" stopColor={colors.canvas} stopOpacity={0.94} />
            <Stop offset="100%" stopColor={colors.canvas} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
const shadow = {
  elevation: 4,
  shadowColor: THEME_COLORS.light.neem,
  shadowOffset: { width: 0, height: 5 },
  shadowOpacity: 0.09,
  shadowRadius: 16,
};
function Destination({ index, selected, onPress }: { index: number; selected: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const color = selected ? colors.onLime : colors.inactive;
  return (
    <PressableSpring
      accessibilityRole="tab"
      accessibilityLabel={labels[index]}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ flex: selected ? activeWeight : 1, minWidth: d.target, minHeight: d.target, justifyContent: "center" }}
    >
      <Animated.View style={[{ alignItems: "center", gap: d.navLabelGap, paddingHorizontal: 5 }]}>
        <KharchaAnimatedIcon
          name={icons[index]}
          active={selected}
          color={color}
          size={d.navIcon}
          strokeWidth={selected ? 2.2 : 1.75}
        />
        <Animated.Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.35}
          minimumFontScale={1 / Math.max(1, fontScale)}
          className={
            selected ? "text-center font-sans-bold text-caption" : "text-center font-sans-semibold text-caption"
          }
          style={{ color, maxWidth: "100%" }}
        >
          {labels[index]}
        </Animated.Text>
      </Animated.View>
    </PressableSpring>
  );
}
export function Dock({ active, select, add }: { active: number; select: (index: number) => void; add: () => void }) {
  const colors = useThemeColors();
  const motion = useMotionEnabled();
  const { width, fontScale } = useWindowDimensions();
  const [measured, measure] = useState(0);
  const w = measured || width - 2 * d.screen - d.plus - d.gap;
  const height = dockHeight(fontScale);
  const slot = (w - 2 * d.navInset) / (labels.length - 1 + activeWeight);
  const [pressed, press] = useState(false);
  const dir = I18nManager.isRTL ? -1 : 1;
  const target = dir * active * slot;
  const x = useSharedValue(target);
  useEffect(() => x.set(causalTiming(target, motion, MOTION.tabSwitchMs)), [target, motion, x]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: d.gap, marginHorizontal: d.screen }}>
      <View
        accessibilityRole="tablist"
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        style={{
          ...shadow,
          flex: 1,
          flexDirection: "row",
          height,
          paddingHorizontal: d.navInset,
          borderRadius: d.navRadius,
          backgroundColor: colors.surface,
        }}
      >
        <View
          pointerEvents="none"
          className="absolute inset-0 border border-border"
          style={{ borderRadius: height / 2, borderColor:colors.itemsBorder }}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              start: d.navInset,
              top: d.navInset,
              width: slot * activeWeight,
              height: height - 2 * d.navInset,
              borderRadius: height / 2,
              backgroundColor: colors.lime,
            },
            slide,
          ]}
        />
        {labels.map((label, i) => (
          <Destination
            key={label}
            index={i}
            selected={active === i}
            onPress={() => {
              if (active !== i) select(i);
            }}
          />
        ))}
      </View>
      <PressableSpring
        feedback="medium" accessibilityLabel="Add payment"
        accessibilityHint="Opens the payment form"
        accessibilityRole="button"
        onPress={add}
        onLongPress={Platform.OS === "android" ? () => ToastAndroid.show("Add payment", ToastAndroid.SHORT) : undefined}
        onPressIn={() => press(true)}
        onPressOut={() => press(false)}
        style={{
          ...shadow,
          borderWidth: d.plusRing,
          borderColor: colors.surface,
          width: d.plus,
          height: d.plus,
          borderRadius: d.plus / 2,
          backgroundColor: colors.lime,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <KharchaAnimatedIcon name="Plus" size={24} strokeWidth={2.25} active={pressed} color={colors.onLime} />
      </PressableSpring>
    </View>
  );
}
