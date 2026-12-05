import { persistBackupAndRecord } from "./backup-record";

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
