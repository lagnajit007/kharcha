/**
 * Authoritative DESIGN.md §2 colour tokens shared between runtime props (`useThemeColors()`) and Tailwind config.
 * Only this file and `global.css` hold concrete colour literals.
 */
export const THEME_COLORS = {
  light: {
    canvas: "#F4F6EF",
    surface: "#FFFFFF",
    surfaceRaised: "#FFFFFF",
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
    surface: "#161E19",
    surfaceRaised: "#1E2822",
    surfaceMuted: "#1E2722",
    border: "#323935",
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

export const CATEGORY_COLORS = {
  food: "#4E9F6F",
  travel: "#3F7FBF",
  groceries: "#C9853A",
  shopping: "#8A63B8",
  habits: "#C25A7C",
  bills: "#5A8C99",
  other: "#9A9A6A",
} as const;

export type ThemeColorKey = keyof typeof THEME_COLORS.light;
