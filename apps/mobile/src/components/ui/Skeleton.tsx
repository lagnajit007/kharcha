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
import { cn } from "@/lib/utils";

function SkeletonBox({ className }: { className?: string }) {
  const { reduced, duration } = useMotion();
  const opacity = useSharedValue(reduced ? 0.75 : 0.5);

  useEffect(() => {
    if (reduced) {
      opacity.value = 0.75;
      return;
    }
    opacity.value = withRepeat(
      withTiming(1, { duration: duration.skeleton, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [reduced, duration.skeleton, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={animatedStyle} className={cn("rounded-tile bg-surface-muted", className)} />;
}

/** Payment row placeholder matching TransactionRow metrics. */
function SkeletonRow() {
  return (
    <View className="flex-row items-center gap-3 px-4 py-3.5" accessibilityLabel="Loading row">
      <SkeletonBox className="h-10 w-10 rounded-full" />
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
    <View className="gap-3 rounded-card bg-surface p-6" accessibilityLabel="Loading amount">
      <SkeletonBox className="h-3.5 w-32" />
      <SkeletonBox className="h-11 w-48" />
      <SkeletonBox className="h-3.5 w-40" />
    </View>
  );
}

export const Skeleton = {
  Row: SkeletonRow,
  Card: SkeletonCard,
  ChartBars: SkeletonChartBars,
  Hero: SkeletonHero,
};
