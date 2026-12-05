export type PinThrottleState = { failures: number; lockedUntilElapsedMs: number };

const DELAYS = [30_000, 60_000, 300_000, 900_000] as const;
export const EMPTY_PIN_THROTTLE: PinThrottleState = { failures: 0, lockedUntilElapsedMs: 0 };

/** Monotonic clock for lockout deadlines; wall-clock changes cannot shorten a delay. */
export function monotonicNowMs() {
  return globalThis.performance?.now?.() ?? 0;
}

export function failureDelayMs(failures: number) {
  if (failures <= 5) return 0;
  return DELAYS[Math.min(failures - 6, DELAYS.length - 1)]!;
}

export function nextThrottleState(
  state: PinThrottleState,
  nowElapsedMs: number,
  success = false,
): PinThrottleState {
  if (success) return EMPTY_PIN_THROTTLE;
  const failures = state.failures + 1;
  const delay = failureDelayMs(failures);
  return { failures, lockedUntilElapsedMs: delay ? nowElapsedMs + delay : 0 };
}

export function remainingDelayMs(state: PinThrottleState, nowElapsedMs: number) {
  return Math.max(0, state.lockedUntilElapsedMs - nowElapsedMs);
}

export function parseThrottleState(raw: string | null): PinThrottleState {
  if (!raw) return EMPTY_PIN_THROTTLE;
  try {
    const value = JSON.parse(raw) as Partial<PinThrottleState>;
    if (!Number.isSafeInteger(value.failures) || value.failures! < 0 || !Number.isFinite(value.lockedUntilElapsedMs) || value.lockedUntilElapsedMs! < 0) {
      return EMPTY_PIN_THROTTLE;
    }
    return { failures: value.failures!, lockedUntilElapsedMs: value.lockedUntilElapsedMs! };
  } catch {
    return EMPTY_PIN_THROTTLE;
  }
}
