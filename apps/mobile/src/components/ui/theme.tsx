import { Appearance, useColorScheme } from "react-native";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";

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

/**
 * Concrete RGB/hex colours matching `src/global.css` for React Native props that cannot take
 * NativeWind class names (e.g. TextInput `placeholderTextColor`, Switch tracks, ActivityIndicator).
 */
export const THEME_COLORS = {
  light: {
    canvas: "#F4F6EF",
    surface: "#FFFFFF",
    surfaceMuted: "#ECEFE6",
    border: "#E7EBEA",
    text: "#101511",
    onLight: "#101511",
    onDark: "#FFFFFF",
    textMuted: "#5B655E",
    textFaint: "#97A099",
    neem: "#12332A",
    lime: "#B6F36A",
    limeSoft: "#E6FAD0",
    onLime: "#12332A",
    haldi: "#F4B740",
    sindoor: "#E5484D",
    credit: "#2F8F4E",
  },
  dark: {
    canvas: "#0C110E",
    surface: "#151C18",
    surfaceMuted: "#1E2722",
    border: "#282E2A",
    text: "#EEF2EC",
    onLight: "#101511",
    onDark: "#FFFFFF",
    textMuted: "#A3ADA6",
    textFaint: "#6C766F",
    neem: "#B6F36A",
    lime: "#B6F36A",
    limeSoft: "#233419",
    onLime: "#0C110E",
    haldi: "#F4B740",
    sindoor: "#E5484D",
    credit: "#5EBE78",
  },
} as const;

export type ThemeColorKey = keyof typeof THEME_COLORS.light;

export function useThemeColors() {
  const scheme = useColorScheme();
  return scheme === "dark" ? THEME_COLORS.dark : THEME_COLORS.light;
}
