import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { monthRange } from "@/lib/days";
import { formatINR } from "@/lib/money";
import { useNow } from "@/hooks/use-now";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { ChevronRight, Eye, EyeOff } from "@/components/ui/icons";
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
  owedTotalPaise = 0,
  owedCount = 0,
  onPressOwed,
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
  owedTotalPaise?: number;
  owedCount?: number;
  onPressOwed?: () => void;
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

  const range = monthRange(effectiveNow, 0);
  const daysInMonth = Math.max(28, Math.round((range.to - range.from) / DAY_MS));
  const dayOfMonth = currentMonth
    ? Math.min(daysInMonth, Math.max(1, Math.floor((effectiveNow - range.from) / DAY_MS) + 1))
    : daysInMonth;
  const elapsedRatio = Math.min(1, Math.max(0.05, dayOfMonth / daysInMonth));
  const dailyAvgPaise = Math.round(thisMonthPaise / Math.max(1, dayOfMonth));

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
        <Money paise={thisMonthPaise} size="hero" colorClass="text-text" masked={hidden} />
      </Animated.View>

      <View className="gap-1.5">
        <View className="flex-row items-center justify-between gap-2">
          <View
            className={cn(
              "shrink rounded-full px-3 py-1",
              deltaTone === "down" ? "bg-lime-soft" : deltaTone === "up" ? "bg-haldi-soft" : "bg-surface-muted",
            )}
          >
            <Text
              variant="caption"
              numberOfLines={1}
              className={cn("font-sans-bold", deltaTone === "neutral" ? "text-text-muted" : "text-neem")}
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {pillText}
            </Text>
          </View>
          {onPressMonth ? (
            <MonthPill label={monthLabel} onPress={onPressMonth} />
          ) : null}
        </View>
        {(refundPaise > 0 || refundsExceedSpend) && (
          <View className="flex-row flex-wrap items-center gap-x-2">
            {refundPaise > 0 && (
              <Text variant="caption" className="text-text-muted">
                {hidden ? "Includes refunds" : `Includes ${formatINR(refundPaise)} refunds`}
              </Text>
            )}
            {refundsExceedSpend && (
              <Text variant="caption" className="text-text-muted">
                Refunds exceed spending
              </Text>
            )}
          </View>
        )}
      </View>

      <View className="h-1 w-full overflow-hidden rounded-full bg-surface-muted">
        <Animated.View
          className="h-full w-full rounded-full bg-neem"
          style={[{ transformOrigin: "left center" }, barAnimStyle]}
        />
      </View>

      <View className="flex-row items-start border-t border-border pt-3.5">
        <View className={cn("flex-1 gap-0.5", (owedCount > 0 || owedTotalPaise > 0) && "pr-3")}>
          <Text variant="caption" className="text-text-muted">
            Daily avg
          </Text>
          <Text variant="body-strong" className="text-text" style={{ fontVariant: ["tabular-nums"] }}>
            {hidden ? "₹••••" : `${formatINR(dailyAvgPaise)} / day`}
          </Text>
          <Text variant="caption" className="text-text-muted" style={{ fontVariant: ["tabular-nums"] }}>
            {dayOfMonth} of {daysInMonth} days
          </Text>
        </View>
        {(owedCount > 0 || owedTotalPaise > 0) && (
          <>
            <View className="w-px self-stretch bg-border" />
            <Pressable
              accessibilityRole={onPressOwed ? "button" : "text"}
              accessibilityLabel={`Owed to you: ${hidden ? "amount hidden" : formatINR(owedTotalPaise)}, ${owedCount} pending`}
              disabled={!onPressOwed}
              onPress={(e) => {
                e.stopPropagation?.();
                onPressOwed?.();
              }}
              className="flex-1 gap-0.5 pl-3 active:opacity-75"
            >
              <Text variant="caption" className="text-text-muted">
                Owed to you
              </Text>
              <Text
                variant="body-strong"
                className={owedTotalPaise > 0 ? "text-credit" : "text-text"}
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {hidden ? "₹••••" : owedTotalPaise > 0 ? `+${formatINR(owedTotalPaise)}` : "₹0"}
              </Text>
              <Text variant="caption" className="text-text-muted" style={{ fontVariant: ["tabular-nums"] }}>
                {owedCount > 0 ? `${owedCount} pending ${owedCount === 1 ? "split" : "splits"}` : "All settled"}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </>
  );

  return (
    <View className="gap-3.5 rounded-card border border-border bg-surface p-5">
      <View className="flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <Text variant="caption" className="min-w-0 flex-1 text-text-muted">
          {periodLabel}
        </Text>
        <View className="shrink-0 flex-row items-center gap-1">
          {onPress ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open monthly recap"
              onPress={(e) => {
                e.stopPropagation?.();
                Haptics.selectionAsync()?.catch?.(() => {});
                onPress();
              }}
              className="-my-2 min-h-12 shrink-0 flex-row items-center gap-0.5 rounded-full px-2 active:bg-surface-muted"
            >
              <Text variant="label" numberOfLines={1} maxFontSizeMultiplier={1.35} className="text-neem">
                Recap
              </Text>
              <ChevronRight size={16} className="text-neem" />
            </Pressable>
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
            className="-my-2 -mr-2 h-12 w-12 shrink-0 items-center justify-center rounded-full active:bg-surface-muted"
          >
            {hidden ? <EyeOff size={20} className="text-text-muted" /> : <Eye size={20} className="text-text-muted" />}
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
          className="gap-3.5 active:opacity-85"
        >
          {summary}
        </Pressable>
      ) : (
        <View className="gap-3.5">{summary}</View>
      )}
    </View>
  );
}
