import { Appearance, useColorScheme } from "react-native";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { Db } from "@/db/types";
import { getSetting, setSetting } from "@/db/repo";

export { default as dimensions } from "./dimensions.json";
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
    onLight:"#101511",onDark:"#FFFFFF",
    haldiSoft: "#FDF0D2",
    surfaceRaised:"#FFFFFF",dock: "#FFFFFF",
    inactive: "#5B655E",
    switchThumbOn: "#B6F36A",
    deltaUp: "#FDF0D2",
    deltaDown: "#E6FAD0",
    hero: "#12332A",
    onHero: "#FFFFFF",
    canvas: "#FAFCF8",
    overviewStart: "#C8F58B",
    overviewMiddle: "#E8F7D8",
    surface: "#FFFFFF",
    surfaceMuted: "#F2F5F1",
    itemsBorder: "rgb(231, 234, 226)",
    border: "#E7EBEA",
    text: "#101511",
    textMuted: "#5B655E",
    textFaint: "#606A63",
    neem: "#12332A",
    lime: "#B6F36A",
    limeSoft: "#E6FAD0",
    onLime: "#12332A",
    haldi: "#F4B740",
    sindoor: "#B32D36",
    credit: "#206E3B",
  },
  dark: {
    onLight:"#101511",onDark:"#FFFFFF",
    haldiSoft: "#3A2E12",
    surfaceRaised:"#1E2822",dock: "#1E2722",
    inactive: "#A3ADA6",
    switchThumbOn: "#0C110E",
    deltaUp: "#3A2E12",
    deltaDown: "#233419",
    hero: "#1B3A2F",
    onHero: "#EEF2EC",
    canvas: "#0C110E",
    overviewStart: "#1C422F",
    overviewMiddle: "#173526",
    surface: "#151C18",
    surfaceMuted: "#1E2722",
    itemsBorder: "rgba(255, 255, 255, 0.078431)",
    border: "#282E2A",
    text: "#EEF2EC",
    textMuted: "#A3ADA6",
    textFaint: "#939F95",
    neem: "#B6F36A",
    lime: "#B6F36A",
    limeSoft: "#233419",
    onLime: "#0C110E",
    haldi: "#F4B740",
    sindoor: "#FF878B",
    credit: "#5EBE78",
  },
} as const;

export type ThemeColorKey = keyof typeof THEME_COLORS.light;

// Scoped previews do not write the saved preference or change Android appearance.
const PreviewContext = createContext<"light" | "dark" | null>(null);
export const PreviewTheme = PreviewContext.Provider;

export function useThemeColors() {
  const device = useColorScheme();
  const scheme = useContext(PreviewContext) ?? device;
  return scheme === "dark" ? THEME_COLORS.dark : THEME_COLORS.light;
}
