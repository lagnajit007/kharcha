import { useEffect } from "react";
import { Plus } from "./icons";
import Svg, { Path } from "react-native-svg";
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { MOTION, useMotionEnabled } from "./motion";

// Separate Lucide strokes so activation can settle each part independently.
const strokes = {
  House: ["M3 10 12 3 21 10", "M3 10v10q0 1 1 1h5v-8h6v8h5q1 0 1-1V10"],
  ReceiptText: ["M5 3l2 1 2-1 3 1 3-1 2 1 2-1v18l-2-1-2 1-3-1-3 1-2-1-2 1Z", "M9 8h6", "M9 12h6", "M9 16h4"],
  LayoutGrid: ["M3 3h7v7H3Z", "M14 3h7v7h-7Z", "M3 14h7v7H3Z", "M14 14h7v7h-7Z"],
  Search: ["M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0", "M16 16l5 5"],
  SlidersHorizontal: ["M3 5h18M3 12h18M3 19h18", "M8 3v4", "M16 10v4", "M10 17v4"],
  CircleCheck: ["M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0", "M8 12l3 3 5-6"],
  Plus: [],
};
type Name = keyof typeof strokes;
const Stroke = Animated.createAnimatedComponent(Path);
function Part({
  name,
  index,
  path,
  progress,
}: {
  name: Name;
  index: number;
  path: string;
  progress: SharedValue<number>;
}) {
  const props = useAnimatedProps(() => {
    const remaining = 1 - Math.max(0, Math.min(1, (progress.get() - index * 0.14) / 0.58));
    const draw = index > 0 && (name === "ReceiptText" || name === "CircleCheck");
    const x =
      name === "SlidersHorizontal" && index
        ? remaining * (index === 2 ? -5 : 5)
        : name === "Search"
          ? remaining * (index ? -3 : 1)
          : 0;
    const y =
      name === "LayoutGrid"
        ? remaining * 4
        : name === "House"
          ? remaining * (index ? 2 : -3)
          : name === "Search"
            ? -x
            : 0;
    return { transform: [{ translateX: x }, { translateY: y }], strokeDashoffset: draw ? remaining * 14 : 0 };
  });
  return (
    <Stroke
      d={path}
      animatedProps={props}
      strokeDasharray={index > 0 && (name === "ReceiptText" || name === "CircleCheck") ? [14, 14] : undefined}
    />
  );
}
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
  useEffect(() => {
    progress.set(active && motion ? 0 : 1);
    if (active && motion)
      progress.set(withTiming(1, { duration: name === "Plus" ? MOTION.buttonPressMs : MOTION.iconMs }));
  }, [active, motion, name, progress]);
  const press = useAnimatedStyle(() => ({
    transform: [{ scale: 0.86 + 0.14 * progress.get() }, { rotate: (progress.get() - 1) * 14 + "deg" }],
  }));
  if (name === "Plus")
    return (
      <Animated.View style={press}>
        <Plus color={color} size={size} strokeWidth={strokeWidth} />
      </Animated.View>
    );
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke={color}
      strokeWidth={strokeWidth}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {strokes[name].map((path, index) => (
        <Part key={path} path={path} index={index} name={name} progress={progress} />
      ))}
    </Svg>
  );
}
