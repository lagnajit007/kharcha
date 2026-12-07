import { Easing, useReducedMotion, withSpring, withTiming } from "react-native-reanimated";

/** Spec 01 & DESIGN.md §7 motion tokens (Reanimated 4 UI-thread). */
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

export const MOTION = {
  buttonPressMs: duration.press,
  chipSelectMs: duration.chip,
  tabSwitchMs: 175,
  sheetOpenMs: 250,
  sheetCloseMs: 200,
  dismissMs: 210,
  entranceMs: 220,
  stepMs: 220,
  barFillMs: 260,
  toastMs: 220,
} as const;

export const STAGE_MOTION = {
  pressScale,
  entranceOffsetY: 12,
  monthSlideOffsetX: 16,
  swipeTagThresholdDp: 84,
  crispSpring: { damping: 22, stiffness: 260, mass: 0.85 },
  sheetSpring,
  dismissSpring: { damping: 20, stiffness: 220, mass: 0.9 },
  easeOutCubic: easing,
  easeInOutCubic: Easing.inOut(Easing.cubic),
} as const;

/** Shared motion hook respecting Android OS "Remove animations" setting. */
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

export function useMotionEnabled() {
  return !useReducedMotion();
}

export function useMotionDuration(ms: number) {
  const reduced = useReducedMotion();
  return reduced ? 0 : ms;
}

export function causalSpring(toValue: number, enabled: boolean, config = STAGE_MOTION.crispSpring) {
  return enabled ? withSpring(toValue, config) : toValue;
}

export function causalTiming(toValue: number, enabled: boolean, durationMs: number = MOTION.entranceMs) {
  return enabled ? withTiming(toValue, { duration: durationMs, easing }) : toValue;
}
