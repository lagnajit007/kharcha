import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { router, usePathname } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { reparseStored, type IngestStats } from "./ingest";
import { backfill, backfillCursor, hasSmsPermission, isSmsEnabled, onNewSms } from "./sms";
import {
  drainPendingNotifications,
  getNotificationHealth,
  hasNotificationAccess,
  isNotificationsEnabled,
  onNewNotification,
  requestNotificationRebind,
  type NotificationHealth,
} from "./notifications";
import { drainPendingTagActions, onTagPromptAction } from "./tag-prompts";
import { dispatchPendingAlerts } from "./alerts";
import { consumePendingShare, onShareText } from "./share";
import { registerBackgroundCapture } from "./background";

export type CheckSummary = IngestStats & {
  smsCreated: number;
  notifCreated: number;
  notifMerged: number;
};

type Ctx = {
  enabled: boolean;
  notificationsEnabled: boolean;
  notificationAccess: boolean;
  notificationHealth: NotificationHealth | null;
  running: boolean;
  progress: number;
  last: CheckSummary | null;
  lastError: string | null;
  /** Read new SMS and queued UPI notifications now. */
  runNow: () => Promise<CheckSummary | null>;
  refreshHealth: () => void;
};

const CaptureContext = createContext<Ctx>({
  enabled: false,
  notificationsEnabled: false,
  notificationAccess: false,
  notificationHealth: null,
  running: false,
  progress: 0,
  last: null,
  lastError: null,
  runNow: async () => null,
  refreshHealth: () => {},
});
export const useCapture = () => useContext(CaptureContext);

/**
 * Keeps SMS and UPI notification capture current (B2, B4): back-fills SMS and drains queued
 * UPI app alerts on open, AppState active, and live broadcast/notification events.
 */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const { mutate } = useDb();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  const enabled = useQuery(isSmsEnabled);
  const notificationsEnabled = useQuery(isNotificationsEnabled);
  const [notificationAccess, setNotificationAccess] = useState(hasNotificationAccess);
  const [notificationHealth, setNotificationHealth] = useState<NotificationHealth | null>(getNotificationHealth);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [last, setLast] = useState<CheckSummary | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const busy = useRef(false);

  const refreshHealth = useCallback(() => {
    setNotificationAccess(hasNotificationAccess());
    setNotificationHealth(getNotificationHealth());
  }, []);

  const runNotifs = useCallback(async () => {
    const access = hasNotificationAccess();
    setNotificationAccess(access);
    setNotificationHealth(getNotificationHealth());
    if (!notificationsEnabled || !access) return null;
    const stats = await drainPendingNotifications(mutate);
    setNotificationHealth(getNotificationHealth());
    return stats;
  }, [mutate, notificationsEnabled]);

  const runNow = useCallback(async () => {
    if (busy.current) return null;
    const smsOk = enabled && hasSmsPermission();
    const notifOk = notificationsEnabled && hasNotificationAccess();
    if (!smsOk && !notifOk) {
      refreshHealth();
      return null;
    }

    busy.current = true;
    setRunning(true);
    setProgress(0);
    setLastError(null);
    try {
      mutate((db) => reparseStored(db));
      let smsStats: IngestStats = { seen: 0, duplicates: 0, created: 0, merged: 0, ignored: 0, unrecognised: 0 };
      if (smsOk) {
        const cursor = mutate((db) => backfillCursor(db));
        smsStats = await backfill(mutate, cursor.sinceMs, setProgress, cursor.sinceId);
      }
      let notifStats: IngestStats = { seen: 0, duplicates: 0, created: 0, merged: 0, ignored: 0, unrecognised: 0 };
      if (notifOk) {
        if (!getNotificationHealth()?.listenerConnected) requestNotificationRebind();
        notifStats = await drainPendingNotifications(mutate);
      }
      const combined: CheckSummary = {
        seen: smsStats.seen + notifStats.seen,
        duplicates: smsStats.duplicates + notifStats.duplicates,
        created: smsStats.created + notifStats.created,
        merged: smsStats.merged + notifStats.merged,
        ignored: smsStats.ignored + notifStats.ignored,
        unrecognised: smsStats.unrecognised + notifStats.unrecognised,
        smsCreated: smsStats.created,
        notifCreated: notifStats.created,
        notifMerged: notifStats.merged,
      };
      setLast(combined);
      refreshHealth();
      mutate((db) => dispatchPendingAlerts(db));
      return combined;
    } catch (e) {
      setLastError(e instanceof Error ? e.message : "Could not check new messages right now.");
      refreshHealth();
      return null;
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }, [enabled, mutate, notificationsEnabled, refreshHealth]);

  useEffect(() => {
    if (enabled) registerBackgroundCapture().catch(() => {});
    const timers: ReturnType<typeof setTimeout>[] = [];
    let checkingShare = false;
    const checkShare = () => {
      if (checkingShare) return;
      checkingShare = true;
      consumePendingShare()
        .then((payload) => {
          if (payload) {
            const nav = pathnameRef.current === "/share" ? router.replace : router.push;
            nav({
              pathname: "/share",
              params: {
                text: payload.text,
                imagePath: payload.imagePath ?? "",
                hadImage: payload.hadImage ? "1" : "0",
                ocrError: payload.ocrError ? "1" : "0",
                shareSeq: String(Date.now()),
              },
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          checkingShare = false;
        });
    };
    timers.push(setTimeout(() => drainPendingTagActions(mutate).catch(() => {}), 0));
    timers.push(setTimeout(() => mutate((db) => dispatchPendingAlerts(db)), 200));
    timers.push(setTimeout(checkShare, 150));
    if (enabled || notificationsEnabled) {
      timers.push(setTimeout(() => runNow().catch(() => {}), 0));
    }
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        refreshHealth();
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
    const shareSub = onShareText(() => {
      timers.push(setTimeout(checkShare, 50));
    });
    return () => {
      app.remove();
      sms.remove();
      notif.remove();
      tagAction.remove();
      shareSub.remove();
      timers.forEach(clearTimeout);
    };
  }, [enabled, mutate, notificationsEnabled, refreshHealth, runNotifs, runNow]);

  return (
    <CaptureContext.Provider
      value={{
        enabled,
        notificationsEnabled,
        notificationAccess,
        notificationHealth,
        running,
        progress,
        last,
        lastError,
        runNow,
        refreshHealth,
      }}
    >
      {children}
    </CaptureContext.Provider>
  );
}
