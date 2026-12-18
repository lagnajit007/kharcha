import { dayLabel, formatTime, istDayKey } from "./days";

export type BackupDestination = "shared" | "folder" | "device";

const DEST_LABEL: Record<BackupDestination, string> = {
  shared: "Shared",
  folder: "Folder",
  device: "Device",
};

export function normalizeBackupDestination(raw: string): BackupDestination | null {
  return raw === "shared" || raw === "folder" || raw === "device" ? raw : null;
}

export function formatBackupSummary(lastAt: number, rawDestination: string, now: number): string {
  if (lastAt <= 0) {
    return "No backup saved yet — save an encrypted copy before switching phones.";
  }
  const dest = normalizeBackupDestination(rawDestination);
  const destSuffix = dest ? ` · ${DEST_LABEL[dest]}` : "";
  return `Saved ${dayLabel(istDayKey(lastAt), now)}, ${formatTime(lastAt)}${destSuffix}`;
}

export function formatBackupSettingsHint(lastAt: number, rawDestination: string, now: number): string {
  if (lastAt <= 0) {
    return "Save a phrase-locked copy before switching phones";
  }
  const daysAgo = Math.max(0, Math.floor((now - lastAt) / 86_400_000));
  const when = daysAgo === 0 ? "today" : daysAgo === 1 ? "1 day ago" : `${daysAgo} days ago`;
  const dest = normalizeBackupDestination(rawDestination);
  return `Last backup: ${when}${dest ? ` · ${DEST_LABEL[dest]}` : ""}`;
}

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
