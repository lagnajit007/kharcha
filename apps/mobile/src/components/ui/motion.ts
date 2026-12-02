import { useReducedMotion } from "react-native-reanimated";

/**
 * Standard interaction durations matching UX Redesign §11.
 * Automatically collapses to 0ms when Android Reduce Motion is enabled.
 */
export const MOTION = {
  buttonPressMs: 120,
  chipSelectMs: 140,
  tabSwitchMs: 175,
  sheetOpenMs: 250,
  sheetCloseMs: 200,
  dismissMs: 210,
} as const;

export function useMotionEnabled() {
  return !useReducedMotion();
}

export function useMotionDuration(ms: number) {
  const reduced = useReducedMotion();
  return reduced ? 0 : ms;
}
