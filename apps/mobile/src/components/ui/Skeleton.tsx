import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useMotion } from "@/theme/motion";
import { useThemeColors } from "@/components/ui/theme";
import { cn } from "@/lib/utils";

function SkeletonBox({ className }: { className?: string }) {
  const { reduced, duration } = useMotion();
  const colors = useThemeColors();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      progress.value = 0.25;
      return;
    }
    const linear = Easing.linear ?? Easing.inOut(Easing.ease);
    progress.value = withRepeat(
      withTiming(1, { duration: duration.skeleton || 1200, easing: linear }),
      -1,
      true,
    );
  }, [reduced, duration.skeleton, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0.75 : 0.45 + progress.value * 0.45,
    backgroundColor: progress.value > 0.5 ? colors.surfaceRaised : colors.surfaceMuted,
  }));
  return <Animated.View style={animatedStyle} className={cn("rounded-tile bg-surface-muted", className)} />;
}

/** Payment row placeholder matching TransactionRow metrics. */
function SkeletonRow() {
  return (
    <View className="flex-row items-center gap-3 px-4 py-3.5" accessibilityLabel="Loading row">
      <SkeletonBox className="h-11 w-11 rounded-tile" />
      <View className="flex-1 gap-2">
        <SkeletonBox className="h-4 w-40" />
        <SkeletonBox className="h-3 w-28" />
      </View>
      <SkeletonBox className="h-5 w-16" />
    </View>
  );
}

/** Surface card placeholder. */
function SkeletonCard() {
  return (
    <View className="gap-3 rounded-card border border-border bg-surface p-5" accessibilityLabel="Loading summary">
      <SkeletonBox className="h-3.5 w-28" />
      <SkeletonBox className="h-7 w-44" />
      <SkeletonBox className="h-3.5 w-36" />
    </View>
  );
}

/** Horizontal chart bar placeholders. */
function SkeletonChartBars() {
  return (
    <View className="gap-3 rounded-card border border-border bg-surface p-5" accessibilityLabel="Loading breakdown">
      <SkeletonBox className="h-4 w-32" />
      <SkeletonBox className="h-5 w-full" />
      <SkeletonBox className="h-5 w-4/5" />
      <SkeletonBox className="h-5 w-3/5" />
    </View>
  );
}

/** Hero money card placeholder. */
function SkeletonHero() {
  return (
    <View className="gap-3 rounded-card border border-border bg-surface p-5" accessibilityLabel="Loading amount">
      <SkeletonBox className="h-3.5 w-32" />
      <SkeletonBox className="h-11 w-48" />
      <SkeletonBox className="h-6 w-36 rounded-full" />
    </View>
  );
}

/** Layout-matched Home skeleton (hero + status row + 2 tiles + 3 recent rows). */
function SkeletonHome() {
  return (
    <View className="gap-3 px-5 pt-2" accessibilityLabel="Loading Home">
      <SkeletonHero />
      <View className="rounded-card border border-border bg-surface p-4">
        <SkeletonBox className="h-4 w-36" />
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1 gap-2 rounded-card border border-border bg-surface p-4">
          <SkeletonBox className="h-3 w-20" />
          <SkeletonBox className="h-4 w-24" />
          <SkeletonBox className="h-6 w-16" />
        </View>
        <View className="flex-1 gap-2 rounded-card border border-border bg-surface p-4">
          <SkeletonBox className="h-3 w-20" />
          <SkeletonBox className="h-4 w-24" />
          <SkeletonBox className="h-6 w-16" />
        </View>
      </View>
      <View className="rounded-card border border-border bg-surface py-1">
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </View>
    </View>
  );
}

/** Layout-matched Payments skeleton (day header + 6 rows). */
function SkeletonPayments() {
  return (
    <View className="gap-2 px-5 pt-2" accessibilityLabel="Loading Payments">
      <View className="flex-row items-center justify-between py-2">
        <SkeletonBox className="h-3.5 w-16" />
        <SkeletonBox className="h-3.5 w-20" />
      </View>
      <View className="rounded-card border border-border bg-surface">
        {Array.from({ length: 6 }, (_, idx) => (
          <SkeletonRow key={idx} />
        ))}
      </View>
    </View>
  );
}

/** Layout-matched Items skeleton (unlock card + 4 bar rows). */
function SkeletonItems() {
  return (
    <View className="gap-3 px-5 pt-2" accessibilityLabel="Loading Items">
      <SkeletonCard />
      <View className="rounded-card bg-surface"><SkeletonRow/><SkeletonRow/><SkeletonRow/></View>
    </View>
  );
}

export const Skeleton = {
  Row: SkeletonRow,
  Card: SkeletonCard,
  ChartBars: SkeletonChartBars,
  Hero: SkeletonHero,
  Home: SkeletonHome,
  Payments: SkeletonPayments,
  Items: SkeletonItems,
};
