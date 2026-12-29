import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Swipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import * as Haptics from "expo-haptics";
import { STAGE_MOTION, useMotionEnabled } from "@/components/ui/motion";
import { Pencil } from "@/components/ui/icons";
import { Text } from "@/components/ui/primitives";
import type { SwipeGroup } from "./swipe-group";

function tick() {
  Haptics.selectionAsync().catch(() => {});
}

function EditAction({ progress, onPress }: { progress: SharedValue<number>; onPress: () => void }) {
  const ticked = useSharedValue(false);
  useAnimatedReaction(
    () => progress.get(),
    (value) => {
      if (value <= 0.01) ticked.set(false);
      else if (!ticked.get() && value >= STAGE_MOTION.editThreshold) {
        ticked.set(true);
        scheduleOnRN(tick);
      }
    },
  );
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, Math.min(1, progress.get()));
    return {
      opacity: t,
      transform: [{ translateX: (1 - t) * STAGE_MOTION.editIconOffsetDp }, { scale: 0.8 + 0.2 * t }],
    };
  });
  const reveal = useAnimatedStyle(() => ({ opacity: Math.min(1, progress.get() * 3) }));
  return (
    <Animated.View
      style={[{ width: STAGE_MOTION.editRevealDp }, reveal]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Pressable
        className="min-h-12 flex-1 items-center justify-center rounded-tile bg-lime active:opacity-80"
        accessibilityRole="button"
        accessibilityLabel="Edit payment"
        onPress={onPress}
      >
        <Animated.View style={style} className="items-center gap-1">
          <Pencil size={19} className="text-on-lime" />
          <Text variant="label" className="text-on-lime">
            Edit
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

export function SwipeEdit({
  identity,
  onEdit,
  children,
  group,
  reduced = false,
}: {
  identity: string;
  onEdit: () => void;
  children: ReactNode;
  group: SwipeGroup;
  reduced?: boolean;
}) {
  const ref = useRef<SwipeableMethods>(null);
  const motion = useMotionEnabled() && !reduced;
  useLayoutEffect(() => {
    const handle = ref.current;
    handle?.reset();
    return () => {
      if (handle) group.release(handle);
    };
  }, [identity, group, motion]);
  if (!motion) return <>{children}</>;
  const claim = () => {
    if (ref.current) group.claim(ref.current);
  };
  return (
    <Swipeable
      ref={ref}
      overshootRight={false}
      dragOffsetFromRight={-STAGE_MOTION.editActivationDp}
      dragOffsetFromLeft={STAGE_MOTION.editActivationDp}
      rightThreshold={STAGE_MOTION.editRevealDp * STAGE_MOTION.editThreshold}
      onSwipeableOpenStartDrag={claim}
      onSwipeableWillOpen={claim}
      onSwipeableWillClose={() => {
        if (ref.current) group.release(ref.current);
      }}
      renderRightActions={(progress) => (
        <EditAction
          progress={progress}
          onPress={() => {
            group.close();
            onEdit();
          }}
        />
      )}
    >
      <View className="bg-canvas">{children}</View>
    </Swipeable>
  );
}
