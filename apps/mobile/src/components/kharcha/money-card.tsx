import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { monthRange } from "@/lib/days";
import { formatINR } from "@/lib/money";
import { useNow } from "@/hooks/use-now";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Eye, EyeOff } from "@/components/ui/icons";
import { Money } from "@/components/ui/money";
import { MOTION, STAGE_MOTION } from "@/components/ui/motion";
import { MonthPill, Text, cn } from "@/components/ui/primitives";
import { useMotion } from "@/theme/motion";

const DAY_MS = 86_400_000;

/**
 * The Home money card (§2.1): deep forest/neem block with inline month pill, `hero` amount
 * with 200 ms crossfade, lime comparison/day-progress pill, and 3 px lime progress line.
 */
export function MoneyCard({
  monthLabel,
  monthOffset = 0,
  thisMonthPaise,
  lastMonthPaise,
  lastMonthLabel,
  refundPaise = 0,
  hasHistoryBeforePrevious = false,
  refundsExceedSpend = false,
  onPress,
  onPressMonth,
  currentMonth = false,
  now,
  amountsHidden,
  onToggleHideAmounts,
}: {
  monthLabel: string;
  monthOffset?: number;
  thisMonthPaise: number;
  lastMonthPaise: number;
  lastMonthLabel: string;
  refundPaise?: number;
  hasHistoryBeforePrevious?: boolean;
  refundsExceedSpend?: boolean;
  onPress?: () => void;
  onPressMonth?: () => void;
  currentMonth?: boolean;
  now?: number;
  amountsHidden?: boolean;
  onToggleHideAmounts?: () => void;
}) {
  const { reduced } = useMotion();
  const { hidden: contextHidden, toggle: contextToggle } = useHideAmounts();
  const hidden = amountsHidden ?? contextHidden;
  const toggleHidden = onToggleHideAmounts ?? contextToggle;
  const clockNow = useNow();
  const effectiveNow = now ?? clockNow;
  const periodLabel = `Spent in ${monthLabel}`;
  const shortPrev = lastMonthLabel.slice(0, 3);
  const shortCurrent = monthLabel.slice(0, 3);

  const range = monthRange(effectiveNow, 0);
  const daysInMonth = Math.max(28, Math.round((range.to - range.from) / DAY_MS));
  const dayOfMonth = currentMonth
    ? Math.min(daysInMonth, Math.max(1, Math.floor((effectiveNow - range.from) / DAY_MS) + 1))
    : daysInMonth;
  const elapsedRatio = Math.min(1, Math.max(0.05, dayOfMonth / daysInMonth));

  const prevOffsetRef = useRef(monthOffset);
  const prevKeyRef = useRef(`${monthLabel}-${thisMonthPaise}`);
  const shiftX = useSharedValue(0);
  const amountOpacity = useSharedValue(1);
  const barScaleX = useSharedValue(elapsedRatio);

  useEffect(() => {
    const nextKey = `${monthLabel}-${thisMonthPaise}`;
    const prevOffset = prevOffsetRef.current;
    const keyChanged = nextKey !== prevKeyRef.current;
    prevOffsetRef.current = monthOffset;
    prevKeyRef.current = nextKey;

    if (reduced) {
      shiftX.value = 0;
      amountOpacity.value = 1;
      barScaleX.value = elapsedRatio;
      return;
    }

    if (keyChanged) {
      const dir = monthOffset === prevOffset ? 0 : monthOffset < prevOffset ? -1 : 1;
      shiftX.value = dir * STAGE_MOTION.entranceOffsetY;
      amountOpacity.value = 0.25;
      shiftX.value = withTiming(0, { duration: 180, easing: STAGE_MOTION.easeOutCubic });
      amountOpacity.value = withTiming(1, { duration: 180, easing: STAGE_MOTION.easeOutCubic });
    }
    barScaleX.value = withTiming(elapsedRatio, { duration: MOTION.barFillMs, easing: STAGE_MOTION.easeOutCubic });
  }, [amountOpacity, barScaleX, elapsedRatio, monthLabel, monthOffset, reduced, shiftX, thisMonthPaise]);

  const amountAnimStyle = useAnimatedStyle(() => ({
    opacity: amountOpacity.value,
    transform: [{ translateX: shiftX.value }],
  }));

  const barAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: barScaleX.value }],
  }));

  let pillText = `Day ${dayOfMonth} of ${daysInMonth}`;
  let deltaTone: "down" | "up" | "neutral" = "neutral";
  if (lastMonthPaise > 0) {
    const diff = thisMonthPaise - lastMonthPaise;
    if (diff === 0) {
      pillText = `Same as ${shortPrev}`;
    } else if (diff < 0) {
      deltaTone = "down";
      pillText = hidden ? `▼ vs ${shortPrev}` : `▼ ${formatINR(Math.abs(diff))} vs ${shortPrev}`;
    } else {
      deltaTone = "up";
      pillText = hidden ? `▲ vs ${shortPrev}` : `▲ ${formatINR(diff)} vs ${shortPrev}`;
    }
  } else if (!currentMonth) {
    pillText = hasHistoryBeforePrevious ? `No spend in ${shortPrev}` : `${monthLabel}`;
  }

  const summary = (
    <>
      <Animated.View style={amountAnimStyle}>
        <Money paise={thisMonthPaise} size="hero" colorClass="text-on-hero" masked={hidden} />
      </Animated.View>

      <View className="gap-2.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <View
            className={cn(
              "self-start rounded-full px-3 py-1",
              deltaTone === "down" ? "bg-lime-soft" : deltaTone === "up" ? "bg-haldi-soft" : "bg-lime",
            )}
          >
            <Text
              variant="caption"
              className={cn("font-sans-bold", deltaTone === "neutral" ? "text-on-lime" : "text-neem")}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {pillText}
            </Text>
          </View>
          {refundPaise > 0 && (
            <Text variant="caption" className="text-on-hero/80">
              {hidden ? "Includes refunds" : `Includes ${formatINR(refundPaise)} refunds`}
            </Text>
          )}
          {refundsExceedSpend && (
            <Text variant="caption" className="text-on-hero/80">
              Refunds exceed spending
            </Text>
          )}
        </View>
        <View className="h-[3px] w-full overflow-hidden rounded-full bg-white/20">
          <Animated.View
            className="h-full w-full rounded-full bg-lime"
            style={[{ transformOrigin: "left center" }, barAnimStyle]}
          />
        </View>
      </View>
    </>
  );

  return (
    <View className="gap-3.5 rounded-card bg-hero p-5">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text variant="label" className="min-w-[120px] flex-1 text-on-hero/75">
          {periodLabel}
        </Text>
        <View className="flex-row items-center gap-1.5 shrink-0">
          {onPressMonth ? (
            <MonthPill
              tone="on-hero"
              label={shortCurrent}
              accessibilityLabel={`Choose month, ${monthLabel}`}
              onPress={onPressMonth}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show amounts" : "Hide amounts"}
            accessibilityState={{ checked: hidden }}
            hitSlop={4}
            onPress={(e) => {
              e.stopPropagation?.();
              toggleHidden();
            }}
            className="h-12 w-12 items-center justify-center rounded-full bg-white/15 active:bg-white/25"
          >
            {hidden ? <EyeOff size={18} className="text-on-hero" /> : <Eye size={18} className="text-on-hero" />}
          </Pressable>
        </View>
      </View>

      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${periodLabel}: ${hidden ? "amount hidden" : formatINR(thisMonthPaise)}. ${pillText}.`}
          accessibilityHint="Open details for this month"
          onPress={() => {
            Haptics.selectionAsync()?.catch?.(() => {});
            onPress();
          }}
          className="gap-3.5 active:opacity-80"
        >
          {summary}
        </Pressable>
      ) : (
        <View className="gap-3.5">{summary}</View>
      )}
    </View>
  );
}
