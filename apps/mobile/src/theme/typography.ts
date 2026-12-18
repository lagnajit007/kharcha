/** Type scale tokens matching DESIGN.md §3. */
export const FONT_FAMILY = {
  sans: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  heavy: "Inter_800ExtraBold",
} as const;

export const TYPOGRAPHY = {
  hero: { fontSize: 44, lineHeight: 46, letterSpacing: -1.5 },
  title: { fontSize: 28, lineHeight: 32, letterSpacing: -0.8 },
  heading: { fontSize: 20, lineHeight: 26 },
  cardTitle: { fontSize: 17, lineHeight: 23 },
  body: { fontSize: 16, lineHeight: 22 },
  label: { fontSize: 14, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16 },
} as const;
