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
    files: ["src/components/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/theme.tsx", "**/*.test.ts", "**/*.test.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
          message: "Use a shared semantic theme token instead of a raw color literal.",
        },
      ],
    },
  },
  {
    ignores: ["dist/*", "android/*", "ios/*", ".expo/*", "drizzle/meta/*"],
  },
]);
