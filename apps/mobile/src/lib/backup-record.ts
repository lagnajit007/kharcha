/** Records a backup timestamp only after the platform confirms the file was saved. */
export async function persistBackupAndRecord(
  save: () => Promise<boolean>,
  record: (timestamp: number) => void,
  now: () => number = Date.now,
): Promise<boolean> {
  const saved = await save();
  if (saved) record(now());
  return saved;
}
