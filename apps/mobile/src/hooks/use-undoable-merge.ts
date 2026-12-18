import { useCallback, useEffect, useRef, useState } from "react";

const UNDO_WINDOW_MS = 5_000;

/**
 * Shared 5-second undoable merge helper (Spec 07): optimistically hides the merged source row,
 * executes `commit` after 5 s (or on unmount), and cancels cleanly if the user taps Undo.
 */
export function useUndoableMerge(notify: (message: string, undo?: () => void) => void) {
  const [pendingHiddenIds, setPendingHiddenIds] = useState<number[]>([]);
  const timersRef = useRef<Map<number, { timer: ReturnType<typeof setTimeout>; commit: () => void }>>(new Map());

  const flushAll = useCallback(() => {
    for (const [id, entry] of timersRef.current.entries()) {
      clearTimeout(entry.timer);
      timersRef.current.delete(id);
      try {
        entry.commit();
      } catch {
        // Ignore if source/target was deleted concurrently.
      }
    }
    setPendingHiddenIds([]);
  }, []);

  useEffect(() => flushAll, [flushAll]);

  const scheduleMerge = useCallback(
    (sourceId: number, label: string, commit: () => void) => {
      if (timersRef.current.has(sourceId)) return;
      setPendingHiddenIds((prev) => (prev.includes(sourceId) ? prev : [...prev, sourceId]));
      const timer = setTimeout(() => {
        timersRef.current.delete(sourceId);
        setPendingHiddenIds((prev) => prev.filter((id) => id !== sourceId));
        commit();
      }, UNDO_WINDOW_MS);
      timersRef.current.set(sourceId, { timer, commit });
      notify(label, () => {
        const pending = timersRef.current.get(sourceId);
        if (pending) {
          clearTimeout(pending.timer);
          timersRef.current.delete(sourceId);
        }
        setPendingHiddenIds((prev) => prev.filter((id) => id !== sourceId));
      });
    },
    [notify],
  );

  return { pendingHiddenIds, scheduleMerge };
}
