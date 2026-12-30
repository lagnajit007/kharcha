const d = require("./src/components/ui/dimensions.json");
/**
 * DESIGN.md §11 theme mapping. Theme-dependent colours come from CSS variables in src/global.css
 * (light and dark); brand fills that never change are fixed here. Components never use raw values.
 */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // Keep text-hero a font size only. A colors.hero entry also generates a competing text color.
      backgroundColor: { hero: token("hero") },
      colors: {
        lime: { DEFAULT: "#B6F36A", strong: "#A3E555", soft: token("lime-soft") },
        neem: { DEFAULT: token("neem"), strong: token("neem-strong") },
        haldi: { DEFAULT: "#F4B740", soft: token("haldi-soft") },
        sindoor: { DEFAULT: token("sindoor"), filled: "#B32D36", soft: token("sindoor-soft") },
        credit: token("credit"),
        "on-hero": token("on-hero"),
        "on-lime": token("on-lime"),
        canvas: token("canvas"),
        surface: token("surface"), "surface-raised":token("surface-raised"),
        "surface-muted": token("surface-muted"),
        border: token("border"),
        text: token("text"),
        "text-muted": token("text-muted"),
        "text-faint": token("text-faint"),
        // §2.4 category colours: dots and chart fills only, never text.
        cat: {
          food: "#4E9F6F",
          travel: "#3F7FBF",
          groceries: "#C9853A",
          shopping: "#8A63B8",
          habits: "#C25A7C",
          bills: "#5A8C99",
          other: "#9A9A6A",
        },
      },
      borderRadius: {
        card: d.card + "px",
        sheet: d.sheet + "px",
        control: "16px",
        input: d.input + "px",
        tile: d.tile + "px",
        nav: d.navRadius + "px",
      },
      fontFamily: {
        // Inter files per weight (Android can't synthesise weights from one file).
        sans: ["Inter_500Medium"],
        "sans-semibold": ["Inter_600SemiBold"],
        "sans-bold": ["Inter_700Bold"],
        "sans-heavy": ["Inter_800ExtraBold"],
      },
      // §3 type scale: [size, line height]
      fontSize: {
        hero: ["44px", { lineHeight: "46px", letterSpacing: "-1.5px" }],
        title: ["28px", { lineHeight: "32px", letterSpacing: "-0.8px" }],
        "screen-title": ["22px", { lineHeight: "28px", letterSpacing: "-0.4px" }],
        heading: ["20px", { lineHeight: "26px" }],
        "card-title": ["17px", { lineHeight: "23px" }],
        body: ["16px", { lineHeight: "22px" }],
        label: ["14px", { lineHeight: "18px" }],
        caption: ["13px", { lineHeight: "18px" }],
      },
      spacing: { 18: "72px", ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v + "px"])) },
    },
  },
  plugins: [],
};
