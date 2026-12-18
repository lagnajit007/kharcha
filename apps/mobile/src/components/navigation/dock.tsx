import { createContext, useEffect, useState } from "react";
import { Platform, ToastAndroid, Pressable, View, useWindowDimensions, I18nManager } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { useSharedValue, useAnimatedStyle } from "react-native-reanimated";
import { dimensions as d, THEME_COLORS, useThemeColors } from "../ui/theme";
import { causalTiming, MOTION, useMotionEnabled } from "../ui/motion";
import { KharchaAnimatedIcon } from "../ui/animated-icon";

export const FilterVisibility = createContext<(visible: boolean) => void>(() => {});
const labels = ["Home", "Payments", "Items"];
const icons = ["House", "ReceiptText", "LayoutGrid"] as const;
function dockHeight(fontScale: number) {
  return d.nav + Math.ceil(d.navLabelLine * Math.max(0, fontScale - 1));
}
export function useDockPadding() {
  const { fontScale } = useWindowDimensions();
  return useSafeAreaInsets().bottom + d.clearance + dockHeight(fontScale) + d.section;
}
const shadow = {
  elevation: 5,
  shadowColor: THEME_COLORS.light.neem,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.16,
  shadowRadius: 24,
};
function Destination({ index, selected, onPress }: { index: number; selected: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  const motion = useMotionEnabled();
  const { fontScale } = useWindowDimensions();
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const color = selected ? colors.onLime : colors.inactive;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={labels[index]}
      accessibilityState={{ selected }}
      onPress={onPress}
      onPressIn={() => scale.set(causalTiming(0.98, motion, MOTION.buttonPressMs))}
      onPressOut={() => scale.set(causalTiming(1, motion, MOTION.buttonPressMs))}
      style={{ flex: 1, minWidth: d.target, minHeight: d.target, justifyContent: "center" }}
    >
      <Animated.View style={[{ alignItems: "center", gap: d.navLabelGap }, pressStyle]}>
        <KharchaAnimatedIcon
          name={icons[index]}
          active={selected}
          color={color}
          size={d.navIcon}
          strokeWidth={selected ? 2.2 : 1.75}
        />
        <Animated.Text
          numberOfLines={1}
          adjustsFontSizeToFit={fontScale > 1.2}
          minimumFontScale={1 / Math.max(1, fontScale)}
          className={
            selected ? "text-center font-sans-bold text-caption" : "text-center font-sans-semibold text-caption"
          }
          style={{ color, maxWidth: "100%" }}
        >
          {labels[index]}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}
export function Dock({ active, select, add }: { active: number; select: (index: number) => void; add: () => void }) {
  const colors = useThemeColors();
  const motion = useMotionEnabled();
  const { width, fontScale } = useWindowDimensions();
  const [measured, measure] = useState(0);
  const w = measured || width - 2 * d.screen - d.plus - d.gap;
  const height = dockHeight(fontScale);
  const slot = (w - 2 * d.navInset) / labels.length;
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
          borderRadius: height / 2,
          backgroundColor: colors.dock,
        }}
      >
        <View
          pointerEvents="none"
          className="absolute inset-0 border border-border"
          style={{ borderRadius: height / 2 }}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              start: d.navInset,
              top: d.navInset,
              width: slot,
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
      <Pressable
        accessibilityLabel="Add payment"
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
      </Pressable>
    </View>
  );
}
