import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Db } from "./types";
import { EncryptionUnavailableError, KeyMismatchError, openDatabase } from "./client";

type DbState =
  { status: "loading" } | { status: "error"; reason: "encryption" | "key" | "other" } | { status: "ready"; db: Db };

type Ctx = {
  db: Db;
  /** Bumps after every change, so screens re-read. */
  version: number;
  /** Run a change, then refresh screens. Errors propagate to the caller. */
  mutate: <T>(fn: (db: Db) => T) => T;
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

/** Re-runs `read` whenever the database changes. Reads are synchronous and indexed, so this is cheap. */
export function useQuery<T>(read: (db: Db) => T, deps: unknown[] = []): T {
  // Reads hit the database, which React Compiler can't see; it would cache stale results.
  "use no memo";
  const { db, version } = useDb();
  const depsKey = deps.map(depToken).join("\u0001");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(db), [db, version, depsKey]);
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
  const [version, setVersion] = useState(0);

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
    <T,>(fn: (d: Db) => T): T => {
      if (!db) throw new Error("Database not ready");
      const result = fn(db);
      setVersion((v) => v + 1);
      return result;
    },
    [db],
  );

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
  return <DbContext.Provider value={{ db: state.db, version, mutate }}>{children}</DbContext.Provider>;
}
