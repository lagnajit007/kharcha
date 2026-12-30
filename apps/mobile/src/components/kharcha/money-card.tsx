import { ChevronRight } from "@/components/ui/icons";
import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { formatINR } from "@/lib/money";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Money } from "@/components/ui/money";
import { duration, easing, useMotion } from "@/theme/motion";
import { STAGE_MOTION } from "@/components/ui/motion";
import { MonthPill, Text, cn } from "@/components/ui/primitives";

export function MoneyCard({
  monthLabel,
  monthOffset = 0,
  thisMonthPaise,
  lastMonthPaise,
  lastMonthLabel,
  hasHistoryBeforePrevious = false,
  onPress,
  onPressMonth,
  currentMonth = false,
}: {
  monthLabel: string;
  monthOffset?: number;
  thisMonthPaise: number;
  lastMonthPaise: number;
  lastMonthLabel: string;
  hasHistoryBeforePrevious?: boolean;
  onPress?: () => void;
  onPressMonth?: () => void;
  currentMonth?: boolean;
}) {
  const { reduced } = useMotion();
  const { hidden } = useHideAmounts();
  const periodLabel = currentMonth ? "Spent this month" : `Spent in ${monthLabel}`;
  const previous = lastMonthLabel;
  const diff = thisMonthPaise - lastMonthPaise;
  const comparison = hidden
    ? ""
    : lastMonthPaise > 0
      ? diff === 0
        ? `Same as ${previous}`
        : `${diff < 0 ? "▼" : "▲"} ${formatINR(Math.abs(diff))} vs ${previous}`
      : hasHistoryBeforePrevious
        ? `No spend in ${previous}`
        : "";

  const prevOffsetRef = useRef(monthOffset);
  const prevKeyRef = useRef(`${monthLabel}-${thisMonthPaise}`);
  const shiftX = useSharedValue(0);
  const amountOpacity = useSharedValue(1);

  useEffect(() => {
    const nextKey = `${monthLabel}-${thisMonthPaise}`;
    const prevOffset = prevOffsetRef.current;
    const keyChanged = nextKey !== prevKeyRef.current;
    prevOffsetRef.current = monthOffset;
    prevKeyRef.current = nextKey;

    if (reduced) {
      shiftX.value = 0;
      amountOpacity.value = 1;
      return;
    }

    if (keyChanged) {
      const dir = monthOffset === prevOffset ? 0 : monthOffset < prevOffset ? -1 : 1;
      shiftX.value = dir * STAGE_MOTION.entranceOffsetY;
      amountOpacity.value = 0.25;
      shiftX.value = withTiming(0, { duration: duration.chip, easing: easing.emphasizedDecel });
      amountOpacity.value = withTiming(1, { duration: duration.chip, easing: easing.emphasizedDecel });
    }
  }, [amountOpacity, monthLabel, monthOffset, reduced, shiftX, thisMonthPaise]);

  const amountAnimStyle = useAnimatedStyle(() => ({
    opacity: amountOpacity.value,
    transform: [{ translateX: shiftX.value }],
  }));

  function openRecap() {
    Haptics.selectionAsync()?.catch?.(() => {});
    onPress?.();
  }

  return (
    <View className="items-center pb-2">
      <MonthPill label={monthLabel} className="min-h-12 bg-surface" onPress={onPressMonth} />
      <Text variant="label" className="mt-5 text-center text-text-muted">
        {periodLabel}
      </Text>
      <Pressable
        disabled={!onPress}
        accessibilityRole={onPress ? "button" : "text"}
        accessibilityLabel={`${periodLabel}: ${hidden ? "amount hidden" : formatINR(thisMonthPaise)}`}
        accessibilityHint={onPress ? "Open monthly recap" : undefined}
        onPress={openRecap}
        className="w-full items-center justify-center py-2 active:opacity-80"
      >
        <Animated.View className="w-full" style={amountAnimStyle}>
          <Money paise={thisMonthPaise} size="overview" />
        </Animated.View>
      </Pressable>
      {!!comparison && (
        <View
          className={cn(
            "rounded-full px-3 py-1",
            lastMonthPaise > 0 && diff !== 0
              ? diff < 0
                ? "bg-lime-soft"
                : "bg-haldi-soft"
              : "bg-surface-muted",
          )}
        >
          <Text variant="label" className="text-center text-neem">
            {comparison}
          </Text>
        </View>
      )}
      {onPress && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open monthly recap"
          onPress={openRecap}
          className="min-h-12 flex-row items-center justify-center gap-1 px-3 active:opacity-60"
        >
          <Text variant="label" className="text-neem">
            Recap
          </Text>
          <ChevronRight size={16} className="text-neem" />
        </Pressable>
      )}
    </View>
  );
}
