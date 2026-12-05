import { Easing, useReducedMotion, withSpring, withTiming } from "react-native-reanimated";

/**
 * Standard interaction durations matching DESIGN.md §7 and kharcha-android-motion (StageShow Android).
 * Automatically collapses to 0ms when Android Reduce Motion is enabled.
 */
export const MOTION = {
  buttonPressMs: 120,
  chipSelectMs: 140,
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
  pressScale: 0.97,
  entranceOffsetY: 12,
  monthSlideOffsetX: 16,
  swipeTagThresholdDp: 84,
  crispSpring: { damping: 22, stiffness: 260, mass: 0.85 },
  sheetSpring: { damping: 24, stiffness: 230, mass: 0.9 },
  dismissSpring: { damping: 20, stiffness: 220, mass: 0.9 },
  easeOutCubic: Easing.out(Easing.cubic),
  easeInOutCubic: Easing.inOut(Easing.cubic),
} as const;

export function useMotionEnabled() {
  return !useReducedMotion();
}

export function useMotionDuration(ms: number) {
  const reduced = useReducedMotion();
  return reduced ? 0 : ms;
}

/** UI-thread spring helper that snaps immediately when Reduce Motion is active. */
export function causalSpring(toValue: number, enabled: boolean, config = STAGE_MOTION.crispSpring) {
  return enabled ? withSpring(toValue, config) : toValue;
}

/** UI-thread timing helper that snaps immediately when Reduce Motion is active. */
export function causalTiming(toValue: number, enabled: boolean, durationMs: number = MOTION.entranceMs) {
  return enabled
    ? withTiming(toValue, { duration: durationMs, easing: STAGE_MOTION.easeOutCubic })
    : toValue;
}
