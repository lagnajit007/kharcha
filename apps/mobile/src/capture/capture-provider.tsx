import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { reparseStored, type IngestStats } from "./ingest";
import { backfill, backfillStart, hasSmsPermission, isSmsEnabled, onNewSms } from "./sms";
import {
  drainPendingNotifications,
  hasNotificationAccess,
  isNotificationsEnabled,
  onNewNotification,
} from "./notifications";
import { drainPendingTagActions, onTagPromptAction } from "./tag-prompts";
import { dispatchPendingAlerts } from "./alerts";
import { consumePendingShareText, onShareText } from "./share";
import { registerBackgroundCapture } from "./background";

type Ctx = {
  enabled: boolean;
  notificationsEnabled: boolean;
  notificationAccess: boolean;
  running: boolean;
  progress: number;
  last: IngestStats | null;
  /** Read new SMS and queued UPI notifications now. */
  runNow: () => Promise<IngestStats | null>;
};

const CaptureContext = createContext<Ctx>({
  enabled: false,
  notificationsEnabled: false,
  notificationAccess: false,
  running: false,
  progress: 0,
  last: null,
  runNow: async () => null,
});
export const useCapture = () => useContext(CaptureContext);

/**
 * Keeps SMS and UPI notification capture current (B2, B4): back-fills SMS and drains queued
 * UPI app alerts on open, AppState active, and live broadcast/notification events.
 */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const { mutate } = useDb();
  const enabled = useQuery(isSmsEnabled);
  const notificationsEnabled = useQuery(isNotificationsEnabled);
  const [notificationAccess, setNotificationAccess] = useState(hasNotificationAccess);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [last, setLast] = useState<IngestStats | null>(null);
  const busy = useRef(false);

  const runNotifs = useCallback(async () => {
    const access = hasNotificationAccess();
    setNotificationAccess(access);
    if (!notificationsEnabled || !access) return null;
    return drainPendingNotifications(mutate);
  }, [mutate, notificationsEnabled]);

  const runNow = useCallback(async () => {
    if (busy.current) return null;
    const smsOk = enabled && hasSmsPermission();
    const notifOk = notificationsEnabled && hasNotificationAccess();
    if (!smsOk && !notifOk) return null;

    busy.current = true;
    setRunning(true);
    setProgress(0);
    try {
      mutate((db) => reparseStored(db));
      let combined: IngestStats = { seen: 0, duplicates: 0, created: 0, merged: 0, ignored: 0, unrecognised: 0 };
      if (smsOk) {
        const since = mutate((db) => backfillStart(db));
        combined = await backfill(mutate, since, setProgress);
      }
      if (notifOk) {
        const nStats = await drainPendingNotifications(mutate);
        for (const k of Object.keys(combined) as (keyof IngestStats)[]) combined[k] += nStats[k];
      }
      setLast(combined);
      mutate((db) => dispatchPendingAlerts(db));
      return combined;
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }, [enabled, mutate, notificationsEnabled]);

  useEffect(() => {
    if (enabled) registerBackgroundCapture().catch(() => {});
    const timers: ReturnType<typeof setTimeout>[] = [];
    const checkShare = () => {
      const shared = consumePendingShareText();
      if (shared) router.push({ pathname: "/share", params: { text: shared } });
    };
    timers.push(setTimeout(() => drainPendingTagActions(mutate).catch(() => {}), 0));
    timers.push(setTimeout(() => mutate((db) => dispatchPendingAlerts(db)), 200));
    timers.push(setTimeout(checkShare, 150));
    if (enabled || notificationsEnabled) {
      timers.push(setTimeout(() => runNow().catch(() => {}), 0));
    }
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        setNotificationAccess(hasNotificationAccess());
        checkShare();
        drainPendingTagActions(mutate).catch(() => {});
        runNow().catch(() => {});
      }
    });
    const sms = enabled
      ? onNewSms(() => {
          timers.push(setTimeout(() => runNow().catch(() => {}), 1500));
          timers.push(setTimeout(() => runNow().catch(() => {}), 5000));
        })
      : { remove() {} };
    const notif = notificationsEnabled
      ? onNewNotification(() => {
          timers.push(setTimeout(() => runNotifs().catch(() => {}), 600));
        })
      : { remove() {} };
    const tagAction = onTagPromptAction(() => {
      timers.push(setTimeout(() => drainPendingTagActions(mutate).catch(() => {}), 0));
    });
    const shareSub = onShareText(({ text }) => {
      if (text) router.push({ pathname: "/share", params: { text } });
    });
    return () => {
      app.remove();
      sms.remove();
      notif.remove();
      tagAction.remove();
      shareSub.remove();
      timers.forEach(clearTimeout);
    };
  }, [enabled, mutate, notificationsEnabled, runNotifs, runNow]);

  return (
    <CaptureContext.Provider
      value={{ enabled, notificationsEnabled, notificationAccess, running, progress, last, runNow }}
    >
      {children}
    </CaptureContext.Provider>
  );
}
