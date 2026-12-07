// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: { "no-console": "error" },
  },
  {
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}", "src/lock/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'JSXText[value=/!/]',
          message: "Avoid exclamation marks in user-facing Kharcha UI copy.",
        },
        {
          selector: 'JSXText[value=/\\b(seamless|effortless|empower|leverage|supercharge|elevate|journey|delve|smart insights|powered by ai|tailored|oops|are you sure|please note|welcome back|TODO:)\\b/i]',
          message: "Use plain, factual Kharcha voice (see docs/VOICE.md).",
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/theme/colors.ts", "src/components/ui/theme.tsx", "src/merchants/bundled.ts", "**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
          message: "Use a shared semantic theme token instead of a raw color literal.",
        },
        {
          selector: 'JSXText[value=/!/]',
          message: "Avoid exclamation marks in user-facing Kharcha UI copy.",
        },
        {
          selector: 'JSXText[value=/\\b(seamless|effortless|empower|leverage|supercharge|elevate|journey|delve|smart insights|powered by ai|tailored|oops|are you sure|please note|welcome back|TODO:)\\b/i]',
          message: "Use plain, factual Kharcha voice (see docs/VOICE.md).",
        },
      ],
    },
  },
  {
    ignores: ["dist/*", "android/*", "ios/*", ".expo/*", "drizzle/meta/*"],
  },
]);
