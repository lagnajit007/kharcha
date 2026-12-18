import { Pressable, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { monthRange } from "@/lib/days";
import { formatINR } from "@/lib/money";
import { useNow } from "@/hooks/use-now";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Eye, EyeOff } from "@/components/ui/icons";
import { Money } from "@/components/ui/money";
import { MonthPill, Text, cn } from "@/components/ui/primitives";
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
  amountsHidden,
  onToggleHideAmounts,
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

  const cardBody = (
    <View className="gap-3.5 rounded-card bg-hero p-5">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text variant="label" className="min-w-[120px] flex-1 text-on-hero/75" numberOfLines={2}>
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
            className="h-11 w-11 items-center justify-center rounded-full bg-white/15 active:bg-white/25"
          >
            {hidden ? <EyeOff size={18} className="text-on-hero" /> : <Eye size={18} className="text-on-hero" />}
          </Pressable>
        </View>
      </View>

      <Animated.View key={`${monthLabel}-${thisMonthPaise}`} entering={reduced ? undefined : FadeIn.duration(200)}>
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
          <View className="h-full rounded-full bg-lime" style={{ width: `${Math.round(elapsedRatio * 100)}%` }} />
        </View>
      </View>
    </View>
  );

  const spokenTotal = hidden ? "amount hidden" : formatINR(thisMonthPaise);

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={`${periodLabel}: ${spokenTotal}. ${pillText}.`}
      >
        {cardBody}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${periodLabel}: ${spokenTotal}. ${pillText}. Open payments for this period`}
      onPress={() => {
        Haptics.selectionAsync()?.catch?.(() => {});
        onPress();
      }}
      className="active:opacity-95"
    >
      {cardBody}
    </Pressable>
  );
}
