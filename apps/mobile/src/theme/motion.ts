import {MOTION,STAGE_MOTION} from "@/components/ui/motion";
import {Easing,useReducedMotion,withSpring,withTiming} from "react-native-reanimated";
export const duration = {
  press: 120,
  chip: 200,
  sheet: 280,
  skeleton: 1200,
} as const;

export const sheetSpring = {
  damping: 20,
  stiffness: 220,
} as const;

export const easing = Easing.out(Easing.cubic);
export const pressScale = 0.98;

export function useMotion() {
  const reduced = useReducedMotion();
  return {
    reduced,
    pressScale: reduced ? 1 : pressScale,
    duration: reduced
      ? { press: 0, chip: 0, sheet: 0, skeleton: 0 }
      : duration,
    sheetSpring,
    easing,
    spring: (toValue: number, config = STAGE_MOTION.crispSpring) =>
      reduced ? toValue : withSpring(toValue, config),
    timing: (toValue: number, durationMs: number = MOTION.entranceMs) =>
      reduced ? toValue : withTiming(toValue, { duration: durationMs, easing }),
  };
}

