import {
  pinCooldownLabel,
  failureDelayMs,
  nextThrottleState,
  parseThrottleState,
  reconcileThrottleState,
  remainingDelayMs,
  type PinThrottleState,
} from "./pin-throttle";

describe("persisted PIN throttling", () => {
  it("allows the first five failures and then increases delays to a 15 minute cap", () => {
    let state: PinThrottleState = { failures: 0, lockedUntilElapsedMs: 0 };
    for (let attempt = 1; attempt <= 5; attempt++) {
      state = nextThrottleState(state, 1000, false, 1_700_000_000_000);
      expect(state.failures).toBe(attempt);
      expect(state.lockedUntilElapsedMs).toBe(0);
    }
    for (const delay of [30_000, 60_000, 300_000, 900_000, 900_000]) {
      state = nextThrottleState(state, 1000, false, 1_700_000_000_000);
      expect(state.lockedUntilElapsedMs - 1000).toBe(delay);
    }
  });

  it("uses monotonic elapsed time for remaining delay and does not use wall-clock changes", () => {
    const state: PinThrottleState = {
      failures: 6,
      lockedUntilElapsedMs: 40_000,
      anchorElapsedMs: 10_000,
      savedWallMs: 1_700_000_000_000,
    };
    expect(remainingDelayMs(state, 10_000)).toBe(30_000);
    expect(remainingDelayMs(state, 40_000)).toBe(0);
  });

  it("re-anchors safely across a reboot instead of inflating the lockout for hours or days", () => {
    const preReboot = nextThrottleState(
      { failures: 7, lockedUntilElapsedMs: 0 },
      200_000_000,
      false,
      1_700_000_000_000,
    );
    // Suppose 90s elapsed across a reboot while the 8th attempt penalty was 300s (5 min)
    const { state: afterReboot, changed } = reconcileThrottleState(
      preReboot,
      15_000,
      1_700_000_090_000,
    );
    expect(changed).toBe(true);
    expect(remainingDelayMs(afterReboot, 15_000)).toBe(210_000);
    // Rolling the wall clock backwards across reboot still cannot shorten the penalty below 0 wall elapsed
    const { state: rewound } = reconcileThrottleState(preReboot, 15_000, 1_600_000_000_000);
    expect(remainingDelayMs(rewound, 15_000)).toBe(300_000);
  });

  it("caps legacy pre-reboot state when monotonic clock reset makes remaining delay exceed max penalty", () => {
    const legacyRaw = JSON.stringify({ failures: 7, lockedUntilElapsedMs: 200_060_000 });
    const parsed = parseThrottleState(legacyRaw);
    const { state, changed } = reconcileThrottleState(parsed, 15_000, 1_700_000_000_000);
    expect(changed).toBe(true);
    expect(remainingDelayMs(state, 15_000)).toBe(60_000);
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

it("shows the remaining PIN delay without rounding down or leaving a stale warning", () => {
  expect(pinCooldownLabel(900000)).toBe("Try again in 15:00");
  expect(pinCooldownLabel(30000)).toBe("Try again in 0:30");
  expect(pinCooldownLabel(1)).toBe("Try again in 0:01");
  expect(pinCooldownLabel(0)).toBe("");
});
