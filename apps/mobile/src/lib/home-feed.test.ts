import { excludeToTagFromRecent, pickHomeNotice, shouldShowSmsGapBanner, shouldShowSwipeHint } from "./home-feed";

const DAY_MS = 86_400_000;

describe("Home feed H13/H14 and SMS-gap helpers", () => {
  it("excludes payments shown in To-tag from Recent (H13)", () => {
    const recent = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const toTag = [{ id: 2 }, { id: 4 }];
    expect(excludeToTagFromRecent(recent, toTag)).toEqual([{ id: 1 }, { id: 3 }]);
    expect(excludeToTagFromRecent([{ id: 2 }], [{ id: 2 }])).toEqual([]);
  });

  it("hides the swipe hint after three sessions or the first swipe (H14)", () => {
    expect(shouldShowSwipeHint(1, false)).toBe(true);
    expect(shouldShowSwipeHint(3, false)).toBe(true);
    expect(shouldShowSwipeHint(4, false)).toBe(false);
    expect(shouldShowSwipeHint(1, true)).toBe(false);
  });

  it("shows the calm SMS-gap line only after 3+ days without captured SMS while manual entries exist", () => {
    const now = 1_760_000_000_000;
    const fourDaysAgo = now - 4 * DAY_MS;
    expect(
      shouldShowSmsGapBanner({
        smsEnabled: true,
        smsPermissionGranted: true,
        manualCount: 2,
        latestSmsAt: fourDaysAgo,
        smsEnabledAt: fourDaysAgo,
        dismissedAt: null,
        now,
      }),
    ).toBe(true);

    expect(
      shouldShowSmsGapBanner({
        smsEnabled: true,
        smsPermissionGranted: true,
        manualCount: 2,
        latestSmsAt: now - 2 * DAY_MS,
        smsEnabledAt: fourDaysAgo,
        dismissedAt: null,
        now,
      }),
    ).toBe(false);

    expect(
      shouldShowSmsGapBanner({
        smsEnabled: true,
        smsPermissionGranted: true,
        manualCount: 0,
        latestSmsAt: fourDaysAgo,
        smsEnabledAt: fourDaysAgo,
        dismissedAt: null,
        now,
      }),
    ).toBe(false);

    expect(
      shouldShowSmsGapBanner({
        smsEnabled: true,
        smsPermissionGranted: true,
        manualCount: 2,
        latestSmsAt: fourDaysAgo,
        smsEnabledAt: fourDaysAgo,
        dismissedAt: now - 2 * DAY_MS,
        now,
      }),
    ).toBe(false);
  });

  it("picks at most one Home notice in strict priority order", () => {
    expect(
      pickHomeNotice({
        hasBalanceGap: true,
        showBatteryTip: true,
        showSmsGapBanner: true,
        showBackupReminder: true,
      }),
    ).toBe("balanceGap");
    expect(
      pickHomeNotice({
        hasBalanceGap: false,
        showBatteryTip: true,
        showSmsGapBanner: true,
        showBackupReminder: true,
      }),
    ).toBe("batteryTip");
    expect(
      pickHomeNotice({
        hasBalanceGap: false,
        showBatteryTip: false,
        showSmsGapBanner: true,
        showBackupReminder: true,
      }),
    ).toBe("smsGap");
    expect(
      pickHomeNotice({
        hasBalanceGap: false,
        showBatteryTip: false,
        showSmsGapBanner: false,
        showBackupReminder: true,
      }),
    ).toBe("backupReminder");
    expect(
      pickHomeNotice({
        hasBalanceGap: false,
        showBatteryTip: false,
        showSmsGapBanner: false,
        showBackupReminder: false,
      }),
    ).toBeNull();
  });
});
