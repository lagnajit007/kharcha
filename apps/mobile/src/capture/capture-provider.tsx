import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import { reparseStored, type IngestStats } from "./ingest";
import { backfill, backfillStart, hasSmsPermission, isSmsEnabled, onNewSms } from "./sms";
import { registerBackgroundCapture } from "./background";

type Ctx = {
  enabled: boolean;
  running: boolean;
  progress: number;
  last: IngestStats | null;
  /** Read new SMS now; the first run imports the chosen range. */
  runNow: () => Promise<IngestStats | null>;
};

const CaptureContext = createContext<Ctx>({
  enabled: false,
  running: false,
  progress: 0,
  last: null,
  runNow: async () => null,
});
export const useCapture = () => useContext(CaptureContext);

/**
 * Keeps SMS capture current (B2): back-fills on app open and every return to the app (edge 11), and
 * reads the inbox a moment after the phone signals a new SMS, so payments appear within seconds.
 */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const { mutate } = useDb();
  const enabled = useQuery(isSmsEnabled);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [last, setLast] = useState<IngestStats | null>(null);
  const busy = useRef(false);

  const runNow = useCallback(async () => {
    if (busy.current || !hasSmsPermission()) return null;
    busy.current = true;
    setRunning(true);
    setProgress(0);
    try {
      // Messages stored by an older parser get another read first (edge 8).
      mutate((db) => reparseStored(db));
      const since = mutate((db) => backfillStart(db));
      const stats = await backfill(mutate, since, setProgress);
      setLast(stats);
      return stats;
    } finally {
      busy.current = false;
      setRunning(false);
    }
  }, [mutate]);

  useEffect(() => {
    if (!enabled) return;
    registerBackgroundCapture().catch(() => {});
    runNow().catch(() => {});
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") runNow().catch(() => {});
    });
    // The default SMS app writes to the inbox just after the broadcast; read twice to be sure.
    const timers: ReturnType<typeof setTimeout>[] = [];
    const sms = onNewSms(() => {
      timers.push(setTimeout(() => runNow().catch(() => {}), 1500));
      timers.push(setTimeout(() => runNow().catch(() => {}), 5000));
    });
    return () => {
      app.remove();
      sms.remove();
      timers.forEach(clearTimeout);
    };
  }, [enabled, runNow]);

  return (
    <CaptureContext.Provider value={{ enabled, running, progress, last, runNow }}>{children}</CaptureContext.Provider>
  );
}
