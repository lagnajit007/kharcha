import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { formatINR } from "@/lib/money";
import { MOTION, STAGE_MOTION, useMotionEnabled } from "@/components/ui/motion";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Money } from "@/components/ui/money";
import { Card, Text, cn } from "@/components/ui/primitives";

/**
 * Habit / goal card (UI_LANGUAGE.md §5.9): 44 dp tinted tile, name + subtitle, limit readout,
 * and 6 dp full-width progress bar. Neutral copy, status in text as well as colour.
 */
export function GoalCard({
  name,
  emoji,
  icon,
  spentPaise,
  limitPaise,
  countLabel,
  spentCount,
  limitCount,
  tintClass,
}: {
  name: string;
  emoji?: string;
  icon?: ReactNode;
  spentPaise: number;
  limitPaise: number;
  countLabel?: string;
  spentCount?: number;
  limitCount?: number;
  tintClass?: string;
}) {
  const { hidden } = useHideAmounts();
  const motion = useMotionEnabled();
  const countMode = !limitPaise && !!limitCount;
  const ratio = countMode ? (spentCount ?? 0) / limitCount! : limitPaise > 0 ? spentPaise / limitPaise : 0;
  const clamped = Math.min(Math.max(ratio, 0), 1);
  const progress = useSharedValue(motion ? 0 : clamped);

  useEffect(() => {
    progress.set(
      motion ? withTiming(clamped, { duration: MOTION.barFillMs, easing: STAGE_MOTION.easeOutCubic }) : clamped,
    );
  }, [clamped, motion, progress]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.get() * 100)}%`,
  }));

  const fill = ratio >= 1 ? "bg-sindoor" : ratio >= 0.8 ? "bg-haldi" : "bg-lime";
  const tileTint = tintClass ?? (ratio >= 1 ? "bg-sindoor-soft" : ratio >= 0.8 ? "bg-haldi-soft" : "bg-lime-soft");
  const state =
    ratio > 1 ? "Over your limit" : ratio === 1 ? "Limit reached" : ratio >= 0.8 ? "Near your limit" : "Within limit";
  const rightDetail = countMode
    ? `${spentCount ?? 0} of ${limitCount} times`
    : hidden
      ? "••••"
      : `${formatINR(spentPaise)} of ${formatINR(limitPaise)}`;

  return (
    <Card className="gap-3">
      <View className="flex-row flex-wrap items-center gap-3">
        <View className={cn("h-11 w-11 shrink-0 items-center justify-center rounded-tile", tileTint)}>
          {icon ?? <Text variant="heading">{emoji}</Text>}
        </View>
        <View className="min-w-0 grow basis-1/2 gap-0.5">
          <Text variant="body-strong">{name}</Text>
          <Text variant="caption">{[countLabel, state].filter(Boolean).join(" · ")}</Text>
        </View>
        <View className="max-w-full grow items-end">
          {countMode ? (
            <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
              {spentCount ?? 0} times
            </Text>
          ) : (
            <Money paise={spentPaise} className="font-sans-bold" />
          )}
          <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
            {rightDetail}
          </Text>
        </View>
      </View>
      <View className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <Animated.View className={cn("h-full rounded-full", fill)} style={fillStyle} />
      </View>
    </Card>
  );
}
