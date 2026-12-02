import { useEffect, useRef, type ReactNode } from "react";
import { useDb, useQuery } from "@/db/provider";
import { getSetting } from "@/db/repo";
import { LOGO_DISCOVERY_SETTING, LogoDiscoveryQueue } from "./queue";

/**
 * Runs asynchronous merchant logo discovery in the background when opt-in discovery is enabled.
 * Never blocks transaction rendering or core UI.
 */
export function MerchantLogoProvider({ children }: { children: ReactNode }) {
  const { db, version, mutate } = useDb();
  const enabled = useQuery((d) => getSetting(d, LOGO_DISCOVERY_SETTING, "0") === "1");
  const running = useRef(false);
  const queueRef = useRef<LogoDiscoveryQueue | null>(null);

  useEffect(() => {
    if (!queueRef.current) {
      queueRef.current = new LogoDiscoveryQueue({
        onResolved: () => {
          mutate(() => {});
        },
      });
    }
    if (!enabled || running.current) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled || running.current) return;
      running.current = true;
      queueRef.current
        ?.processPendingBatch(db, 10)
        .catch(() => {})
        .finally(() => {
          running.current = false;
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [db, enabled, mutate, version]);

  return <>{children}</>;
}
