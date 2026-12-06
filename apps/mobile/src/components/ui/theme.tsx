import { Appearance, useColorScheme } from "react-native";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";
import { THEME_COLORS, type ThemeColorKey } from "@/theme/colors";

export { THEME_COLORS, type ThemeColorKey };

export const THEME_PREFERENCE_KEY = "appearance.theme";
export const THEME_PREFERENCES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export function normalizeThemePreference(value: string): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

const ThemePreferenceContext = createContext<{
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
} | null>(null);

/** Installed only after the encrypted database opens, so saved appearance is restored before screens render. */
export function ThemeProvider({ db, children }: { db: Db; children: ReactNode }) {
  const [preference, setPreferenceState] = useState(() =>
    normalizeThemePreference(getSetting(db, THEME_PREFERENCE_KEY, "system")),
  );

  useLayoutEffect(() => {
    Appearance.setColorScheme(preference === "system" ? "auto" : preference);
  }, [preference]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      setSetting(db, THEME_PREFERENCE_KEY, next);
      setPreferenceState(next);
    },
    [db],
  );

  const value = useMemo(() => ({ preference, setPreference }), [preference, setPreference]);
  return <ThemePreferenceContext.Provider value={value}>{children}</ThemePreferenceContext.Provider>;
}

export function useThemePreference() {
  const value = useContext(ThemePreferenceContext);
  if (!value) throw new Error("useThemePreference outside ThemeProvider");
  return value;
}

export function useThemeColors() {
  const scheme = useColorScheme();
  return scheme === "dark" ? THEME_COLORS.dark : THEME_COLORS.light;
}
