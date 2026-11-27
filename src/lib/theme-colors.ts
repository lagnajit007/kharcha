/**
 * Literal colours for places CSS variables can't reach: the web manifest, <meta name="theme-color">
 * and generated icons. They mirror UI Arc's --background (light/dark) and the blue --accent in
 * src/components/arc/foundation.css. This is the only file in src/ (outside vendored arc/) allowed
 * to contain hex colours; the no-hex test enforces that.
 */
export const themeColors = {
  light: "#ffffff", // --background, light (oklch 100% 0 0)
  dark: "#141414", // --background, dark (oklch 19% 0 0)
  accent: "#0562ef", // --accent, data-accent="blue"
} as const;
