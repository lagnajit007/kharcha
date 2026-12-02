import { useColorScheme } from "react-native";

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
