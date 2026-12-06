/**
 * Background back-fill (B2, edges 11 and 13): about every 15 minutes Android may wake the app to read
 * new SMS into the encrypted database. Needs the phone to have been unlocked (the database key is
 * kept "when unlocked"); if it isn't, the task skips and the next run or app open catches up.
 * This file must be imported at start-up so the task is defined before Android calls it.
 */
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { openDatabase } from "@/db/client";
import type { Db } from "@/db/types";
import { BETA_FEATURES } from "@/lib/features";
import { backfill, backfillCursor, hasSmsPermission, isSmsEnabled } from "./sms";
import { dispatchPendingAlerts } from "./alerts";

export const SMS_TASK = "kharcha-sms-backfill";

class BackgroundCaptureStoppedError extends Error {}
let captureGeneration = 0;

/** Invalidate any currently running task before the app clears its stored records. */
export function stopBackgroundCapture() {
  captureGeneration++;
}

TaskManager.defineTask(SMS_TASK, async () => {
  // Play builds strip SMS capture cleanly even if an older task definition existed.
  if (!BETA_FEATURES.smsCapture) return BackgroundTask.BackgroundTaskResult.Success;
  const taskGeneration = captureGeneration;
  try {
    if (!hasSmsPermission()) return BackgroundTask.BackgroundTaskResult.Success;
    const { db, sqlite } = await openDatabase({ existingOnly: true });
    try {
      if (taskGeneration !== captureGeneration || !isSmsEnabled(db)) {
        return BackgroundTask.BackgroundTaskResult.Success;
      }
      const cursor = backfillCursor(db);
      const guardedRun = <T,>(fn: (d: Db) => T): T => {
        if (taskGeneration !== captureGeneration) throw new BackgroundCaptureStoppedError();
        return fn(db);
      };
      await backfill(guardedRun, cursor.sinceMs, undefined, cursor.sinceId);
      guardedRun((d) => dispatchPendingAlerts(d));
    } finally {
      sqlite.closeSync();
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    if (taskGeneration !== captureGeneration) return BackgroundTask.BackgroundTaskResult.Success;
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerBackgroundCapture() {
  if (await TaskManager.isTaskRegisteredAsync(SMS_TASK)) return;
  await BackgroundTask.registerTaskAsync(SMS_TASK, { minimumInterval: 15 });
}

export async function unregisterBackgroundCapture() {
  if (await TaskManager.isTaskRegisteredAsync(SMS_TASK)) await BackgroundTask.unregisterTaskAsync(SMS_TASK);
}
