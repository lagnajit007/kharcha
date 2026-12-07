import { BACKUP_REMINDER_AFTER_DAYS, shouldShowBackupReminder } from "./backup-reminder";

const DAY_MS = 86_400_000;

describe("Spec 07 & 08 backup reminder rules", () => {
  const dayNoonUtc = Date.UTC(2026, 11, 6, 6, 30, 0); // 12:00 PM IST

  it("does not remind before week 1 or with 0 payments", () => {
    expect(
      shouldShowBackupReminder({
        now: dayNoonUtc,
        paymentCount: 0,
        firstPaymentAt: dayNoonUtc - 20 * DAY_MS,
        lastBackupAt: 0,
        lastRemindedAt: 0,
        dismissedAt: 0,
        quietStartHour: 22,
        quietEndHour: 8,
      }),
    ).toBe(false);

    expect(
      shouldShowBackupReminder({
        now: dayNoonUtc,
        paymentCount: 3,
        firstPaymentAt: dayNoonUtc - 5 * DAY_MS,
        lastBackupAt: 0,
        lastRemindedAt: 0,
        dismissedAt: 0,
        quietStartHour: 22,
        quietEndHour: 8,
      }),
    ).toBe(false);
  });

  it("reminds after 14 days without backup and caps to max once per week", () => {
    const base = {
      now: dayNoonUtc,
      paymentCount: 10,
      firstPaymentAt: dayNoonUtc - 30 * DAY_MS,
      lastBackupAt: dayNoonUtc - BACKUP_REMINDER_AFTER_DAYS * DAY_MS,
      lastRemindedAt: 0,
      dismissedAt: 0,
      quietStartHour: 22,
      quietEndHour: 8,
    };
    expect(shouldShowBackupReminder(base)).toBe(true);
    expect(shouldShowBackupReminder({ ...base, lastRemindedAt: dayNoonUtc - 3 * DAY_MS })).toBe(false);
    expect(shouldShowBackupReminder({ ...base, dismissedAt: dayNoonUtc - 2 * DAY_MS })).toBe(false);
  });

  it("respects quiet hours", () => {
    const nightUtc = Date.UTC(2026, 11, 6, 17, 30, 0); // 11:00 PM IST
    expect(
      shouldShowBackupReminder({
        now: nightUtc,
        paymentCount: 10,
        firstPaymentAt: nightUtc - 30 * DAY_MS,
        lastBackupAt: 0,
        lastRemindedAt: 0,
        dismissedAt: 0,
        quietStartHour: 22,
        quietEndHour: 8,
      }),
    ).toBe(false);
  });
});
