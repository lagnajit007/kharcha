import { Text as RNText } from "react-native";
import { render } from "@testing-library/react-native";
import { GoalCard } from "./goal-card";

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: {
      View: (props: Record<string, unknown>) =>
        React.createElement(Native.View, props, props.children as React.ReactNode),
      createAnimatedComponent: (c: unknown) => c,
    },
    useSharedValue: (v: number) => ({ value: v, get: () => v, set: jest.fn() }),
    useAnimatedStyle: (fn: () => object) => fn(),
    Easing: {
      out: (fn: (t: number) => number) => fn,
      inOut: (fn: (t: number) => number) => fn,
      cubic: (t: number) => t,
    },
    withTiming: (v: number) => v,
    useReducedMotion: () => false,
  };
});

describe("GoalCard", () => {
  it("renders custom icon cleanly without '🎯' emoji for category goals", async () => {
    const ui = await render(
      <GoalCard
        name="Food & Drinks"
        icon={<RNText testID="target-icon">ICON</RNText>}
        spentPaise={120_000}
        limitPaise={150_000}
      />,
    );

    expect(ui.getByTestId("target-icon")).toBeTruthy();
    expect(ui.queryByText("🎯")).toBeNull();
    expect(ui.getByText("Food & Drinks")).toBeTruthy();
    expect(ui.getByText("Near your limit")).toBeTruthy();
  });

  it("renders item emoji when emoji prop is supplied", async () => {
    const ui = await render(
      <GoalCard
        name="Chai"
        emoji="☕"
        spentPaise={30_000}
        limitPaise={100_000}
      />,
    );

    expect(ui.getByText("☕")).toBeTruthy();
    expect(ui.getByText("Within limit")).toBeTruthy();
  });
});
