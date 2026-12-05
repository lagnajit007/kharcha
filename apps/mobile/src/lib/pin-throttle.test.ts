import { failureDelayMs, nextThrottleState, remainingDelayMs, type PinThrottleState } from "./pin-throttle";

describe("persisted PIN throttling", () => {
  it("allows the first five failures and then increases delays to a 15 minute cap", () => {
    let state: PinThrottleState = { failures: 0, lockedUntilElapsedMs: 0 };
    for (let attempt = 1; attempt <= 5; attempt++) {
      state = nextThrottleState(state, 1000);
      expect(state.failures).toBe(attempt);
      expect(state.lockedUntilElapsedMs).toBe(0);
    }
    for (const delay of [30_000, 60_000, 300_000, 900_000, 900_000]) {
      state = nextThrottleState(state, 1000);
      expect(state.lockedUntilElapsedMs - 1000).toBe(delay);
    }
  });

  it("uses monotonic elapsed time for remaining delay and does not use wall-clock changes", () => {
    const state = { failures: 6, lockedUntilElapsedMs: 40_000 };
    expect(remainingDelayMs(state, 10_000)).toBe(30_000);
    expect(remainingDelayMs(state, 40_000)).toBe(0);
  });

  it("resets after a valid PIN", () => {
    expect(nextThrottleState({ failures: 9, lockedUntilElapsedMs: 50_000 }, 60_000, true)).toEqual({
      failures: 0,
      lockedUntilElapsedMs: 0,
    });
  });

  it("returns no delay for failures before the threshold", () => {
    expect(failureDelayMs(4)).toBe(0);
  });
});
