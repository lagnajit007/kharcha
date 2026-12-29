import { LogBox } from "react-native";

// Hide only React Native's debugger shortcut over the dock. Warnings still
// appear in Metro and DevTools, including dependency deprecations.
if (__DEV__) {
  LogBox.ignoreLogs([/^Open debugger to view warnings\.$/]);
}
