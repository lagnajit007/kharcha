import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, useColorScheme, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { ChartColumn, House, Plus, ReceiptText } from "@/components/ui/icons";
import { Button as RNRButton } from "@/components/ui/button";
import { Text, cn } from "@/components/ui/primitives";
import { PressableScale } from "@/components/ui/PressableScale";
import { useThemeColors } from "@/components/ui/theme";
import { MOTION, STAGE_MOTION, useMotion } from "@/theme/motion";

export type KharchaTab = "index" | "payments" | "items";

type DestinationProps = {
  label: string;
  icon: typeof House;
  active: boolean;
  fontScale: number;
  dark: boolean;
  onPress: () => void;
};

function Destination({ label, icon: Icon, active, fontScale, dark, onPress }: DestinationProps) {
  const { reduced } = useMotion();
  const progress = useSharedValue(active ? 1 : 0);
  const iconStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.84 + progress.value * 0.16 }],
  }));

  useEffect(() => {
    const target = active ? 1 : 0;
    progress.set(
      reduced
        ? target
        : target
          ? withSpring(target, STAGE_MOTION.crispSpring)
          : withTiming(target, { duration: MOTION.tabSwitchMs, easing: Easing.out(Easing.cubic) }),
    );
  }, [active, progress, reduced]);

  const inactiveIconColor = dark ? "text-text-muted" : "text-on-hero";
  const labelLineHeight = Math.round(16 * fontScale);

  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      haptic={!active}
      onPress={() => {
        if (!active) onPress();
      }}
      className="flex-1 self-stretch items-center justify-center"
    >
      <View className="items-center justify-center gap-0.5">
        <View className="relative h-11 w-11 items-center justify-center rounded-full">
          {active ? (
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, iconStyle]}
              className="rounded-full bg-lime"
            />
          ) : null}
          <Icon
            size={24}
            strokeWidth={active ? 2 : 1.75}
            className={active ? "text-on-lime" : inactiveIconColor}
            style={!active && !dark ? { opacity: 0.64 } : undefined}
          />
        </View>
        {active ? (
          <Animated.View
            entering={reduced ? undefined : FadeIn.duration(MOTION.tabSwitchMs)}
            exiting={reduced ? undefined : FadeOut.duration(MOTION.tabSwitchMs)}
            accessibilityElementsHidden={!active}
            importantForAccessibility={active ? "auto" : "no-hide-descendants"}
          >
            <Text
              variant="caption"
              className={dark ? "text-text" : "text-on-hero"}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={2}
              style={{ lineHeight: labelLineHeight }}
            >
              {label}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </PressableScale>
  );
}

export function BottomNavigation({
  activeRoute,
  onNavigate,
  onAdd,
  hidden = false,
}: {
  activeRoute: KharchaTab;
  onNavigate: (route: KharchaTab) => void;
  onAdd: () => void;
  hidden?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const dark = useColorScheme() === "dark";
  const { fontScale } = useWindowDimensions();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const barHeight = Math.max(64, 44 + Math.ceil(16 * fontScale) + 4);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (hidden || keyboardOpen) return null;

  return (
    <View
      className="w-full items-center bg-transparent px-4"
      style={{ paddingTop: 56, paddingBottom: Math.max(insets.bottom, 12) }}
    >
      <View
        className={cn("w-full flex-row items-center justify-between rounded-full px-2", dark && "border border-border")}
        style={{
          height: barHeight,
          backgroundColor: dark ? colors.surfaceMuted : colors.neem,
          ...(dark
            ? {}
            : {
                elevation: 4,
                shadowColor: colors.neem,
                shadowOpacity: 0.16,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 4 },
              }),
        }}
      >
        {([
          { route: "index", label: "Home", icon: House },
          { route: "payments", label: "Payments", icon: ReceiptText },
          { route: "items", label: "Items", icon: ChartColumn },
        ] as const).map((tab) => (
          <Destination
            key={tab.route}
            label={tab.label}
            icon={tab.icon}
            active={activeRoute === tab.route}
            fontScale={fontScale}
            dark={dark}
            onPress={() => onNavigate(tab.route)}
          />
        ))}
      </View>
      <RNRButton
        variant="default"
        size="icon"
        accessibilityLabel="Add payment"
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          onAdd();
        }}
        className="absolute top-0 z-10 h-14 w-14 rounded-full bg-lime px-0 shadow-none active:scale-[0.98] active:bg-lime-strong"
        style={{
          position: "absolute",
          top: 0,
          left: "50%",
          marginLeft: -28,
          zIndex: 10,
          elevation: 8,
          ...(dark
            ? {}
            : {
                shadowColor: colors.neem,
                shadowOpacity: 0.16,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 4 },
              }),
        }}
      >
        <Plus size={24} className="text-on-lime" />
      </RNRButton>
    </View>
  );
}
