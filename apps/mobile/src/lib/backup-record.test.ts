import { formatBackupSettingsHint, formatBackupSummary, persistBackupAndRecord } from "./backup-record";

describe("persistBackupAndRecord", () => {
  it("records the timestamp only after the file save succeeds", async () => {
    const save = jest.fn().mockResolvedValue(true);
    const record = jest.fn();

    await expect(persistBackupAndRecord(save, record, () => 1234)).resolves.toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(1234);
  });

  it("does not record a cancelled save", async () => {
    const record = jest.fn();

    await expect(persistBackupAndRecord(jest.fn().mockResolvedValue(false), record, () => 1234)).resolves.toBe(false);
    expect(record).not.toHaveBeenCalled();
  });

  it("does not record a failed save and propagates its error", async () => {
    const error = new Error("save failed");
    const record = jest.fn();

    await expect(persistBackupAndRecord(jest.fn().mockRejectedValue(error), record, () => 1234)).rejects.toBe(error);
    expect(record).not.toHaveBeenCalled();
  });
});

describe("backup destination formatting", () => {
  it("formats empty, today, and multi-day backup labels with destination", () => {
    const now = Date.parse("2026-12-07T12:00:00+05:30");
    expect(formatBackupSettingsHint(0, "", now)).toContain("before switching phones");
    expect(formatBackupSettingsHint(now - 3 * 86_400_000, "shared", now)).toBe("Last backup: 3 days ago · Shared");
    expect(formatBackupSettingsHint(now - 86_400_000, "folder", now)).toBe("Last backup: 1 day ago · Folder");
    expect(formatBackupSummary(0, "", now)).toContain("No backup saved yet");
    expect(formatBackupSummary(now, "shared", now)).toContain(" · Shared");
    expect(formatBackupSummary(now, "device", now)).toContain(" · Device");
  });
});
