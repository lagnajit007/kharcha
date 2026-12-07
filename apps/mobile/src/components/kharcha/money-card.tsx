import { Pressable, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { monthRange } from "@/lib/days";
import { formatINR } from "@/lib/money";
import { useNow } from "@/hooks/use-now";
import { ChevronDown } from "@/components/ui/icons";
import { Money } from "@/components/ui/money";
import { Text } from "@/components/ui/primitives";
import { useMotion } from "@/theme/motion";

const DAY_MS = 86_400_000;

/**
 * The Home money card (§2.1): deep forest/neem block with inline month pill, `hero` amount
 * with 200 ms crossfade, lime comparison/day-progress pill, and 3 px lime progress line.
 */
export function MoneyCard({
  monthLabel,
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
}: {
  monthLabel: string;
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
}) {
  const { reduced } = useMotion();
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

  let pillText = `Day ${dayOfMonth} of ${daysInMonth}`;
  if (lastMonthPaise > 0) {
    const diff = thisMonthPaise - lastMonthPaise;
    if (diff === 0) pillText = `Same as ${shortPrev}`;
    else pillText = `${diff > 0 ? "▲" : "▼"} ${formatINR(Math.abs(diff))} vs ${shortPrev}`;
  } else if (!currentMonth) {
    pillText = hasHistoryBeforePrevious ? `No spend in ${shortPrev}` : `${monthLabel}`;
  }

  const cardBody = (
    <View className="gap-3.5 rounded-card bg-hero p-5">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="label" className="text-on-hero/75" numberOfLines={1}>
          {periodLabel}
        </Text>
        {onPressMonth ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Choose month, ${monthLabel}`}
            hitSlop={6}
            onPress={(e) => {
              e.stopPropagation?.();
              Haptics.selectionAsync().catch(() => {});
              onPressMonth();
            }}
            className="min-h-8 flex-row items-center gap-1 rounded-full bg-white/15 px-3 py-1 active:opacity-80"
          >
            <Text variant="caption" className="font-sans-semibold text-on-hero" maxFontSizeMultiplier={1.2}>
              {shortCurrent}
            </Text>
            <ChevronDown size={14} className="text-on-hero" />
          </Pressable>
        ) : null}
      </View>

      <Animated.View key={`${monthLabel}-${thisMonthPaise}`} entering={reduced ? undefined : FadeIn.duration(200)}>
        <Money paise={thisMonthPaise} size="hero" colorClass="text-on-hero" />
      </Animated.View>

      <View className="gap-2.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <View className="self-start rounded-full bg-lime px-3 py-1">
            <Text variant="caption" className="font-sans-bold text-on-lime" style={{ fontVariant: ["tabular-nums"] }}>
              {pillText}
            </Text>
          </View>
          {refundPaise > 0 && (
            <Text variant="caption" className="text-on-hero/80">
              Includes {formatINR(refundPaise)} refunds
            </Text>
          )}
          {refundsExceedSpend && (
            <Text variant="caption" className="text-on-hero/80">
              Refunds exceed spending
            </Text>
          )}
        </View>
        <View className="h-[3px] w-full overflow-hidden rounded-full bg-white/20">
          <View className="h-full rounded-full bg-lime" style={{ width: `${Math.round(elapsedRatio * 100)}%` }} />
        </View>
      </View>
    </View>
  );

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={`${periodLabel}: ${formatINR(thisMonthPaise)}. ${pillText}.`}
      >
        {cardBody}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${periodLabel}: ${formatINR(thisMonthPaise)}. ${pillText}. Open payments for this period`}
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
