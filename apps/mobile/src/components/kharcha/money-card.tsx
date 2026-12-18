import { useThemeColors } from "@/components/ui/theme";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { formatINR } from "@/lib/money";
import { Money } from "@/components/ui/money";
import { MOTION, causalTiming, useMotionEnabled } from "@/components/ui/motion";
import { Text } from "@/components/ui/primitives";

/**
 * The Home money card (DESIGN.md §5.1): the only dark block on the screen. Month total in hero
 * type, optional received amount, a lime comparison pill, and a causal ratio bar comparing this month to the prior month.
 */
export function MoneyCard({
  monthLabel,
  thisMonthPaise,
  lastMonthPaise,
  lastMonthLabel,
  receivedPaise = 0,
  onPress,
}: {
  monthLabel: string;
  thisMonthPaise: number;
  lastMonthPaise: number;
  lastMonthLabel: string;
  receivedPaise?: number;
  onPress?: () => void;
}) {
  const motionEnabled = useMotionEnabled();
  const colors = useThemeColors();
  const diff = thisMonthPaise - lastMonthPaise;
  const vs =
    lastMonthPaise === 0
      ? `Nothing in ${lastMonthLabel}`
      : diff === 0
        ? `Same as ${lastMonthLabel}`
        : `${formatINR(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than ${lastMonthLabel}`;
  const progress = lastMonthPaise > 0 ? Math.min(thisMonthPaise / lastMonthPaise, 1) : thisMonthPaise > 0 ? 1 : 0;
  const barProgress = useSharedValue(progress);

  useEffect(() => {
    barProgress.value = causalTiming(progress, motionEnabled, MOTION.barFillMs);
  }, [barProgress, motionEnabled, progress]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.round(barProgress.value * 100)}%`,
  }));

  const cardBody = (
    <View className="gap-3.5 rounded-card bg-hero p-5">
      <Text variant="label" className="text-on-hero/75">
        Spent in {monthLabel}
      </Text>
      <Money paise={thisMonthPaise} size="hero" colorClass="text-on-hero" />
      <View className="flex-row flex-wrap items-center gap-2">
        <View
          style={{
            backgroundColor:
              lastMonthPaise && diff ? (diff > 0 ? colors.deltaUp : colors.deltaDown) : colors.surfaceMuted,
          }}
          className="rounded-full px-3 py-1"
        >
          <Text variant="label" className="text-neem">
            {lastMonthPaise && diff ? (diff > 0 ? "↑ " : "↓ ") : ""}
            {vs}
          </Text>
        </View>
        {receivedPaise > 0 && (
          <View className="rounded-full bg-on-hero/15 px-3 py-1">
            <Text variant="label" className="text-on-hero" style={{ fontVariant: ["tabular-nums"] }}>
              Received {formatINR(receivedPaise)}
            </Text>
          </View>
        )}
      </View>
      <View className="h-1.5 overflow-hidden rounded-full bg-on-hero/15">
        <Animated.View className="h-full rounded-full bg-lime" style={barStyle} />
      </View>
    </View>
  );

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={`Spent in ${monthLabel}: ${formatINR(thisMonthPaise)}. ${vs}${receivedPaise > 0 ? `. Received ${formatINR(receivedPaise)}` : ""}`}
      >
        {cardBody}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Spent in ${monthLabel}: ${formatINR(thisMonthPaise)}. ${vs}. Open item breakdown`}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      className="active:opacity-95"
    >
      {cardBody}
    </Pressable>
  );
}
