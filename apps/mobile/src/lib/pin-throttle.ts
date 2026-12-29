export type PinThrottleState = {
  failures: number;
  lockedUntilElapsedMs: number;
  anchorElapsedMs?: number;
  savedWallMs?: number;
};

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
  nowWallMs = Date.now(),
): PinThrottleState {
  if (success) return EMPTY_PIN_THROTTLE;
  const failures = state.failures + 1;
  const delay = failureDelayMs(failures);
  return {
    failures,
    lockedUntilElapsedMs: delay ? nowElapsedMs + delay : 0,
    anchorElapsedMs: nowElapsedMs,
    savedWallMs: nowWallMs,
  };
}

/**
 * Re-anchors a persisted lockout if the device rebooted or the JS runtime restarted (where the
 * monotonic clock resets near 0). Within one boot session, monotonic elapsed time is trusted so
 * wall-clock rollbacks cannot shorten a lockout. Across a reboot, remaining time is capped by the
 * current failure penalty minus non-negative elapsed wall time.
 */
export function reconcileThrottleState(
  state: PinThrottleState,
  nowElapsedMs: number,
  nowWallMs = Date.now(),
): { state: PinThrottleState; changed: boolean } {
  if (state.lockedUntilElapsedMs <= 0) return { state, changed: false };
  const maxDelay = failureDelayMs(state.failures);
  const monotonicWentBackwards = state.anchorElapsedMs !== undefined && nowElapsedMs < state.anchorElapsedMs;
  const exceedsPenaltyCap = state.lockedUntilElapsedMs - nowElapsedMs > maxDelay;
  if (!monotonicWentBackwards && !exceedsPenaltyCap) {
    return { state, changed: false };
  }
  const wallElapsed =
    state.savedWallMs !== undefined && state.savedWallMs > 0 ? Math.max(0, nowWallMs - state.savedWallMs) : 0;
  const remaining = Math.max(0, maxDelay - wallElapsed);
  return {
    changed: true,
    state: {
      failures: state.failures,
      lockedUntilElapsedMs: remaining > 0 ? nowElapsedMs + remaining : 0,
      anchorElapsedMs: nowElapsedMs,
      savedWallMs: nowWallMs,
    },
  };
}

export function remainingDelayMs(state: PinThrottleState, nowElapsedMs: number, nowWallMs = Date.now()) {
  const { state: active } = reconcileThrottleState(state, nowElapsedMs, nowWallMs);
  return Math.max(0, active.lockedUntilElapsedMs - nowElapsedMs);
}

export function parseThrottleState(raw: string | null): PinThrottleState {
  if (!raw) return EMPTY_PIN_THROTTLE;
  try {
    const value = JSON.parse(raw) as Partial<PinThrottleState>;
    if (!Number.isSafeInteger(value.failures) || value.failures! < 0 || !Number.isFinite(value.lockedUntilElapsedMs) || value.lockedUntilElapsedMs! < 0) {
      return EMPTY_PIN_THROTTLE;
    }
    return {
      failures: value.failures!,
      lockedUntilElapsedMs: value.lockedUntilElapsedMs!,
      anchorElapsedMs:
        typeof value.anchorElapsedMs === "number" && Number.isFinite(value.anchorElapsedMs) && value.anchorElapsedMs >= 0
          ? value.anchorElapsedMs
          : undefined,
      savedWallMs:
        typeof value.savedWallMs === "number" && Number.isFinite(value.savedWallMs) && value.savedWallMs >= 0
          ? value.savedWallMs
          : undefined,
    };
  } catch {
    return EMPTY_PIN_THROTTLE;
  }
}

export function pinCooldownLabel(ms: number) {
  if (ms <= 0) return "";
  const seconds = Math.ceil(ms / 1000);
  return `Try again in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
