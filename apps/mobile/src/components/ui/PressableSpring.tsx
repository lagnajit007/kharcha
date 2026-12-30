import { createContext, useContext, type ReactNode } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { duration as motionDuration, easing as motionEasing } from "@/theme/motion";
import { useMotionEnabled } from "./motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
type Props = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  className?: string;
  feedback?: "selection" | "medium" | "none";
};
export function PressableSpring({
  children,
  style,
  onPress,
  onPressIn,
  onPressOut,
  feedback = "selection",
  accessibilityRole = "button",
  ...props
}: Props) {
  const motion = useMotionEnabled();
  const value = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: motion ? value.get() : 1 }],
    opacity: motion ? 1 : value.get(),
  }));
  function press(down: boolean) {
    value.set(
      withTiming(down ? (motion ? 0.965 : 0.75) : 1, {
        duration: down ? motionDuration.press : motionDuration.chip,
        easing: motionEasing.standard,
      }),
    );
  }
  return (
    <AnimatedPressable
      {...props}
      accessibilityRole={accessibilityRole}
      style={[style, animated]}
      onPressIn={(e) => {
        press(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press(false);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (onPress && feedback === "selection") Haptics.selectionAsync()?.catch?.(() => {});
        if (onPress && feedback === "medium")
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)?.catch?.(() => {});
        onPress?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}
export const SpringControls = createContext(false);
export function Control(props: PressableProps) {
  const spring = useContext(SpringControls);
  const { style, children, ...rest } = props;
  if (!spring || typeof style === "function" || typeof children === "function") return <Pressable {...props} />;
  return (
    <PressableSpring {...rest} feedback="none" style={style}>
      {children}
    </PressableSpring>
  );
}

export function Reveal({ children, fadeOnly = false }: { children: ReactNode; fadeOnly?: boolean }) {
  const motion = useMotionEnabled();
  const entering =
    motion && !fadeOnly
      ? FadeInDown.withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] }).duration(motionDuration.fade)
      : FadeIn.duration(motionDuration.fade);
  return <Animated.View entering={entering}>{children}</Animated.View>;
}
