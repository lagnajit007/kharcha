import { useEffect } from "react";
import { CircleCheck, House, LayoutGrid, Plus, ReceiptText, Search, SlidersHorizontal } from "./icons";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { MOTION, useMotionEnabled } from "./motion";

const STATIC_ICONS = {
  House,
  ReceiptText,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  CircleCheck,
  Plus,
} as const;

type Name = keyof typeof STATIC_ICONS;

/**
 * Native compositor icon transition on activation/press/focus; falls back to static rendering
 * when inactive or under reduced motion.
 */
export function KharchaAnimatedIcon({
  name,
  color,
  size = 24,
  strokeWidth = 1.75,
  active = true,
}: {
  name: Name;
  color: string;
  size?: number;
  strokeWidth?: number;
  active?: boolean;
}) {
  const motion = useMotionEnabled();
  const progress = useSharedValue(1);
  const Icon = STATIC_ICONS[name];

  useEffect(() => {
    if (!active || !motion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(withTiming(1, { duration: name === "Plus" ? MOTION.buttonPressMs : MOTION.iconMs }));
  }, [active, motion, name, progress]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: 0.88 + 0.12 * progress.get() },
      ...(name === "Plus" ? [{ rotate: `${(progress.get() - 1) * 14}deg` }] : []),
    ],
  }));

  if (!active || !motion) {
    return <Icon color={color} size={size} strokeWidth={strokeWidth} />;
  }

  return (
    <Animated.View style={animStyle}>
      <Icon color={color} size={size} strokeWidth={strokeWidth} />
    </Animated.View>
  );
}
