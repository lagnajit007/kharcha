import type { ReactNode } from "react";
import { Pressable, type PressableProps } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useMotion } from "@/theme/motion";
import { cn } from "@/lib/utils";

const AnimatedPressable = Animated?.createAnimatedComponent
  ? Animated.createAnimatedComponent(Pressable)
  : Pressable;

/**
 * UI-thread tactile press scale (`pressScale: 0.98`, `120 ms` duration).
 * Automatically snaps without scaling when Android Reduce Motion is enabled.
 */
export function PressableScale({
  children,
  className,
  disabled,
  haptic = false,
  pressedScale,
  onPress,
  onPressIn,
  onPressOut,
  accessibilityRole = "button",
  ...props
}: PressableProps & {
  children?: ReactNode;
  className?: string;
  haptic?: boolean;
  pressedScale?: number;
}) {
  const { reduced, pressScale, duration, easing } = useMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPressIn={(e) => {
        if (!reduced && !disabled) {
          scale.set(withTiming(pressedScale ?? pressScale, { duration: duration.press, easing }));
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reduced) {
          scale.set(withTiming(1, { duration: duration.press, easing }));
        } else {
          scale.set(1);
        }
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      style={animatedStyle}
      className={cn(disabled && "opacity-50", className)}
      {...props}
    >
      {children}
    </AnimatedPressable>
  );
}
