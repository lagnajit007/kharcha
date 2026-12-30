import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Db } from "./types";
import { EncryptionUnavailableError, KeyMismatchError, openDatabase } from "./client";

export type DbTopic = "payments" | "items" | "settings" | "goals";
export const ALL_TOPICS: readonly DbTopic[] = ["payments", "items", "settings", "goals"];

type TopicVersions = Record<DbTopic, number>;

type DbState =
  { status: "loading" } | { status: "error"; reason: "encryption" | "key" | "other" } | { status: "ready"; db: Db };

type Ctx = {
  db: Db;
  /** Bumps after every change (kept for compatibility). */
  version: number;
  /** Per-topic revision counters so settings writes do not invalidate payment queries. */
  topicVersions: TopicVersions;
  /** Run a change, then refresh only the touched topics (all topics when omitted). */
  mutate: <T>(fn: (db: Db) => T, topics?: readonly DbTopic[]) => T;
};

const DbContext = createContext<Ctx | null>(null);

export function useDb() {
  const ctx = useContext(DbContext);
  if (!ctx) throw new Error("useDb outside DatabaseProvider");
  return ctx;
}

const objIds = new WeakMap<object, number>();
let nextObjId = 1;
function depToken(v: unknown): string {
  if (v === null) return "null";
  if (v === undefined) return "undef";
  if (typeof v === "object" || typeof v === "function") {
    let id = objIds.get(v as object);
    if (!id) {
      id = nextObjId++;
      objIds.set(v as object, id);
    }
    return `o:${id}`;
  }
  return `${typeof v}:${String(v)}`;
}

function timedRead<T>(read: (db: Db) => T, db: Db, topics: readonly DbTopic[]): T {
  if (__DEV__) {
    const start = performance.now();
    const value = read(db);
    const elapsed = performance.now() - start;
    if (elapsed > 4) {
      console.warn(`[useQuery] slow read ${elapsed.toFixed(1)}ms (topics=${topics.join(",")})`);
    }
    return value;
  }
  return read(db);
}

/**
 * Re-runs `read` whenever the subscribed topics (default: all) change.
 * In `__DEV__`, logs synchronous reads exceeding 4 ms to surface JS-thread blockers.
 */
export function useQuery<T>(
  read: (db: Db) => T,
  deps: unknown[] = [],
  topics: readonly DbTopic[] = ALL_TOPICS,
): T {
  // Reads hit the database, which React Compiler can't see; it would cache stale results.
  "use no memo";
  const { db, topicVersions } = useDb();
  const depsKey = deps.map(depToken).join("\u0001");
  const topicKey = topics.map((t) => topicVersions[t]).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => timedRead(read, db, topics), [db, topicKey, depsKey]);
}

export function DatabaseProvider({
  children,
  renderLoading,
  renderError,
}: {
  children: ReactNode;
  renderLoading: () => ReactNode;
  renderError: (reason: "encryption" | "key" | "other", retry: () => void) => ReactNode;
}) {
  const [state, setState] = useState<DbState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [topicVersions, setTopicVersions] = useState<TopicVersions>({
    payments: 0,
    items: 0,
    settings: 0,
    goals: 0,
  });

  useEffect(() => {
    let cancelled = false;
    openDatabase()
      .then(({ db }) => !cancelled && setState({ status: "ready", db }))
      .catch((e) => {
        if (cancelled) return;
        const reason =
          e instanceof EncryptionUnavailableError ? "encryption" : e instanceof KeyMismatchError ? "key" : "other";
        setState({ status: "error", reason });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const db = state.status === "ready" ? state.db : null;
  const mutate = useCallback(
    <T,>(fn: (d: Db) => T, topics: readonly DbTopic[] = ALL_TOPICS): T => {
      if (!db) throw new Error("Database not ready");
      const result = fn(db);
      setTopicVersions((prev) => {
        const next = { ...prev };
        for (const t of topics) next[t] = prev[t] + 1;
        return next;
      });
      return result;
    },
    [db],
  );

  const version = topicVersions.payments + topicVersions.items + topicVersions.settings + topicVersions.goals;

  if (state.status === "loading") return <>{renderLoading()}</>;
  if (state.status === "error")
    return (
      <>
        {renderError(state.reason, () => {
          setState({ status: "loading" });
          setAttempt((n) => n + 1);
        })}
      </>
    );
  return <DbContext.Provider value={{ db: state.db, version, topicVersions, mutate }}>{children}</DbContext.Provider>;
}
