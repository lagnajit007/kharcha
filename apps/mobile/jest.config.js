/**
 * Logic and database tests run in Node; component tests use the React Native preset.
 * Packages shipped as ES modules (e.g. @noble/hashes) must be transformed, so they're allowed below.
 */
const transformIgnorePatterns = [
  "node_modules/(?!((jest-)?react-native|@react-native(-community)?|@rn-primitives/.*)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|@noble/.*|drizzle-orm|nativewind|react-native-css-interop|lucide-react-native|@gorhom/.*|@shopify/.*)",
];

module.exports = {
  projects: [
    {
      displayName: "logic",
      preset: "jest-expo",
      testEnvironment: "node",
      testMatch: ["<rootDir>/src/**/*.test.ts"],
      transformIgnorePatterns,
    },
    {
      displayName: "ui",
      preset: "jest-expo",
      testMatch: ["<rootDir>/src/**/*.test.tsx"],
      transformIgnorePatterns,
    },
  ],
};
