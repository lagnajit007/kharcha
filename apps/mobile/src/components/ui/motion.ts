import { createContext, useContext } from "react";
import { useReducedMotion, withSpring, withTiming } from "react-native-reanimated";
import { duration, easing, spring } from "@/theme/motion";

export const ReducePreview = createContext(false);

/**
 * Compatibility layer re-exporting tokens from `@/theme/motion` (single source of truth).
 */
export const MOTION = {
  buttonPressMs: duration.press,
  chipSelectMs: duration.chip,
  iconMs: duration.fade,
  tabSwitchMs: duration.fade,
  sheetOpenMs: duration.sheetOpen,
  sheetCloseMs: duration.sheetClose,
  dismissMs: duration.exit,
  entranceMs: duration.enter,
  stepMs: duration.enter,
  barFillMs: duration.sheetOpen,
  toastMs: duration.toastIn,
} as const;

export const STAGE_MOTION = {
  editRevealDp: 80,
  editThreshold: 0.5,
  editActivationDp: 22,
  editIconOffsetDp: 12,
  pressScale: 0.97,
  entranceOffsetY: 12,
  monthSlideOffsetX: 16,
  swipeTagThresholdDp: 84,
  crispSpring: spring.crisp,
  sheetSpring: spring.sheet,
  dismissSpring: spring.sheet,
  easeOutCubic: easing.emphasizedDecel,
  easeInOutCubic: easing.standard,
} as const;

export function useMotionEnabled() {
  const reduced = useReducedMotion();
  return !useContext(ReducePreview) && !reduced;
}

export function useMotionDuration(ms: number) {
  const reduced = !useMotionEnabled();
  return reduced ? 0 : ms;
}

/** UI-thread spring helper that snaps immediately when Reduce Motion is active. */
export function causalSpring(toValue: number, enabled: boolean, config = STAGE_MOTION.crispSpring) {
  return enabled ? withSpring(toValue, config) : toValue;
}

/** UI-thread timing helper that snaps immediately when Reduce Motion is active. */
export function causalTiming(toValue: number, enabled: boolean, durationMs: number = MOTION.entranceMs) {
  return enabled ? withTiming(toValue, { duration: durationMs, easing: easing.emphasizedDecel }) : toValue;
}
