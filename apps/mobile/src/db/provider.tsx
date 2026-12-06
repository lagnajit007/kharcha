import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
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

/** Re-runs `read` whenever the database changes. Reads are synchronous and indexed, so this is cheap. */
export function useQuery<T>(read: (db: Db) => T, deps: unknown[] = []): T {
  // Reads hit the database, which React Compiler can't see; it would cache stale results.
  "use no memo";
  const { db, version } = useDb();
  return useMemoized(() => read(db), [db, version, ...deps]);
}

function useMemoized<T>(fn: () => T, deps: unknown[]): T {
  "use no memo";
  const [state, setState] = useState<{ deps: unknown[]; value: T } | null>(null);
  const same = state && state.deps.length === deps.length && state.deps.every((d, i) => Object.is(d, deps[i]));
  if (same) return state.value;
  const value = fn();
  // Store during render (React allows setting state for the component being rendered).
  setState({ deps, value });
  return value;
}

export function DatabaseProvider({
  children,
  renderLoading,
  renderError,
}: {
  children: ReactNode;
  renderLoading: () => ReactNode;
  renderError: (reason: "encryption" | "key" | "other") => ReactNode;
}) {
  const [state, setState] = useState<DbState>({ status: "loading" });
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
  }, []);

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
  if (state.status === "error") return <>{renderError(state.reason)}</>;
  return <DbContext.Provider value={{ db: state.db, version, mutate }}>{children}</DbContext.Provider>;
}
