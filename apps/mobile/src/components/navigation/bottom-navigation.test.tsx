import type { ComponentType } from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { BottomNavigation } from "./BottomNavigation";

jest.mock("react-native-reanimated", () => {
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: {
      View: RN.View,
      createAnimatedComponent: <P extends object>(Component: ComponentType<P>) => Component,
    },
    Easing: { out: (fn: (value: number) => number) => fn, cubic: (value: number) => value },
    FadeIn: { duration: () => ({}) },
    FadeOut: { duration: () => ({}) },
    useSharedValue: (initial: number) => {
      const shared: { value: number; set: (next: number) => void } = {
        value: initial,
        set(next) {
          shared.value = next;
        },
      };
      return shared;
    },
    useAnimatedStyle: (worklet: () => object) => worklet(),
    withSpring: (value: number) => value,
    withTiming: (value: number) => value,
  };
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

jest.mock("@/theme/motion", () => ({
  MOTION: { tabSwitchMs: 175 },
  STAGE_MOTION: { crispSpring: { damping: 22, stiffness: 260, mass: 0.85 } },
  useMotion: () => ({ reduced: false, pressScale: 0.98, duration: { press: 120 }, easing: (value: number) => value }),
}));

jest.mock("@/components/ui/theme", () => ({
  useThemeColors: () => ({
    neem: "#12332A",
    lime: "#B6F36A",
    onLime: "#12332A",
    onHero: "#FFFFFF",
    text: "#101511",
    textMuted: "#5B655E",
    surfaceMuted: "#ECEFE6",
    border: "#12332A1A",
  }),
}));

jest.mock("@/components/ui/icons", () => ({
  ChartColumn: () => null,
  House: () => null,
  Plus: () => null,
  ReceiptText: () => null,
}));

describe("floating bottom navigation", () => {
  it("keeps three destinations and routes the selected tab", async () => {
    const onNavigate = jest.fn();
    const onAdd = jest.fn();
    const screen = await render(
      <BottomNavigation activeRoute="index" onNavigate={onNavigate} onAdd={onAdd} />,
    );

    expect(screen.getByRole("tab", { name: "Home" }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole("tab", { name: "Home" }));
    expect(onNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: "Payments" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Items" })).toBeTruthy();

    await fireEvent.press(screen.getByRole("tab", { name: "Payments" }));
    expect(onNavigate).toHaveBeenCalledWith("payments");
  });

  it("keeps the center Add action separate from tab selection and hides under sheets", async () => {
    const onNavigate = jest.fn();
    const onAdd = jest.fn();
    const screen = await render(
      <BottomNavigation activeRoute="payments" onNavigate={onNavigate} onAdd={onAdd} />,
    );

    await fireEvent.press(screen.getByRole("button", { name: "Add payment" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();

    const hidden = await render(
      <BottomNavigation activeRoute="payments" onNavigate={onNavigate} onAdd={onAdd} hidden />,
    );
    expect(hidden.queryByRole("tab", { name: "Home" })).toBeNull();
  });
});
