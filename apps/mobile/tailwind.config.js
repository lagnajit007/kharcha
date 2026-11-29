/** Colours come from CSS variables in src/global.css (light and dark), never raw values in components. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        background: token("background"),
        surface: token("surface"),
        muted: token("muted"),
        foreground: token("foreground"),
        secondary: token("secondary"),
        border: token("border"),
        accent: token("accent"),
        "accent-foreground": token("accent-foreground"),
        "accent-subtle": token("accent-subtle"),
        danger: token("danger"),
        success: token("success"),
        warning: token("warning"),
      },
      borderRadius: { control: "14px", panel: "20px" },
    },
  },
  plugins: [],
};
