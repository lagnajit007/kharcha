import { Easing, useReducedMotion, withSpring, withTiming } from "react-native-reanimated";

const bezier = (x1: number, y1: number, x2: number, y2: number) =>
  typeof Easing?.bezier === "function" ? Easing.bezier(x1, y1, x2, y2) : Easing?.out?.(Easing?.cubic);

/**
 * Single source of truth for Kharcha motion curves, durations, and springs.
 * Asymmetric Material 3 timing: entrances decelerate longer, exits accelerate shorter.
 */
export const easing = {
  standard: bezier(0.2, 0, 0, 1),
  emphasizedDecel: bezier(0.05, 0.7, 0.1, 1),
  emphasizedAccel: bezier(0.3, 0, 0.8, 0.15),
  linear: Easing?.linear ?? Easing?.out?.(Easing?.cubic),
} as const;

export const duration = {
  press: 100,
  chip: 160,
  fade: 150,
  toastIn: 220,
  toastOut: 160,
  enter: 300,
  exit: 200,
  sheetOpen: 320,
  sheetClose: 220,
  pagePush: 300,
  pagePop: 250,
  shimmer: 1400,
  /** Legacy compatibility alias for older callers. */
  sheet: 320,
  /** Legacy compatibility alias for Skeleton shimmer. */
  skeleton: 1400,
} as const;

export const spring = {
  /** No overshoot on financial sheets. */
  sheet: { damping: 24, stiffness: 300, mass: 1 },
  /** Snappy indicator/pill movement with zero bounce. */
  crisp: { damping: 24, stiffness: 320, mass: 0.9 },
  /** FAB-only subtle press bounce (<= 2%). */
  press: { damping: 18, stiffness: 340, mass: 0.85 },
} as const;

/** Compatibility alias consumed by existing components. */
export const sheetSpring = spring.sheet;
export const pressScale = 0.98;

export function useMotion() {
  const reduced = useReducedMotion();
  return {
    reduced,
    pressScale: reduced ? 1 : pressScale,
    duration: reduced
      ? {
          press: 0,
          chip: 0,
          fade: 0,
          toastIn: 0,
          toastOut: 0,
          enter: 0,
          exit: 0,
          sheetOpen: 0,
          sheetClose: 0,
          pagePush: 0,
          pagePop: 0,
          shimmer: 0,
          sheet: 0,
          skeleton: 0,
        }
      : duration,
    sheetSpring: spring.sheet,
    springConfig: spring,
    easing: easing.standard,
    curves: easing,
    spring: (toValue: number, config = spring.crisp) =>
      reduced ? toValue : withSpring(toValue, config),
    timing: (
      toValue: number,
      durationMs: number = duration.enter,
      curve = easing.emphasizedDecel,
    ) => (reduced ? toValue : withTiming(toValue, { duration: durationMs, easing: curve })),
  };
}
