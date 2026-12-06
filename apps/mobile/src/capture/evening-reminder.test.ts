import { createTestDb } from "@/db/test-db";
import { seedStarter } from "@/db/repo";
import {
  isEveningTimeInQuietHours,
  readEveningReminderSettings,
  writeEveningReminderSettings,
} from "./evening-reminder";

describe("evening reminder settings (Task 2)", () => {
  it("defaults to off at 8:00 PM and persists custom choices", async () => {
    const { db } = await createTestDb();
    seedStarter(db);

    expect(readEveningReminderSettings(db)).toEqual({ enabled: false, hour: 20, minute: 0 });

    writeEveningReminderSettings(db, { enabled: true, hour: 21, minute: 30 });
    expect(readEveningReminderSettings(db)).toEqual({ enabled: true, hour: 21, minute: 30 });

    writeEveningReminderSettings(db, { enabled: false });
    expect(readEveningReminderSettings(db)).toEqual({ enabled: false, hour: 21, minute: 30 });
  });

  it("detects when the chosen hour falls inside quiet hours", () => {
    expect(isEveningTimeInQuietHours(22, 22, 8)).toBe(true);
    expect(isEveningTimeInQuietHours(20, 22, 8)).toBe(false);
    expect(isEveningTimeInQuietHours(22, 0, 0)).toBe(false);
  });
});
