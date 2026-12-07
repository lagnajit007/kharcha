import { useEffect, useRef, useState } from "react";

const DEFAULT_SHOW_AFTER_MS = 400;
const DEFAULT_MIN_HOLD_MS = 300;

/**
 * Prevents loading skeleton flashes on fast SQLite reads: shows nothing under `showAfterMs` (400 ms),
 * and once shown holds visible for at least `minHoldMs` (300 ms).
 */
export function useDelayedLoading(
  isLoading: boolean,
  showAfterMs = DEFAULT_SHOW_AFTER_MS,
  minHoldMs = DEFAULT_MIN_HOLD_MS,
): boolean {
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (isLoading) {
      if (visible) return;
      const timer = setTimeout(() => {
        shownAtRef.current = Date.now();
        setVisible(true);
      }, showAfterMs);
      return () => clearTimeout(timer);
    }

    if (!visible) return;
    const elapsed = shownAtRef.current ? Date.now() - shownAtRef.current : minHoldMs;
    const remaining = Math.max(0, minHoldMs - elapsed);
    const timer = setTimeout(() => {
      shownAtRef.current = null;
      setVisible(false);
    }, remaining);
    return () => clearTimeout(timer);
  }, [isLoading, visible, showAfterMs, minHoldMs]);

  return visible;
}
