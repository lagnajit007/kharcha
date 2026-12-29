import { HideAmountsProvider } from "@/components/ui/hide-amounts";
import { fireEvent, render } from "@testing-library/react-native";
import { MoneyCard } from "./money-card";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/components/ui/icons", () => ({
  Calendar: () => null,
  ChevronDown: () => null,
  ChevronRight: () => null,
  Eye: () => null,
  EyeOff: () => null,
  Search: () => null,
  X: () => null,
}));
jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (component: unknown) => component,
      View: (props: Record<string, unknown>) =>
        React.createElement(Native.View, props, props.children as React.ReactNode),
    },
    FadeIn: { duration: () => ({}) },
    useSharedValue: (v: number) => ({ value: v }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    Easing: {
      out: (fn: (t: number) => number) => fn,
      inOut: (fn: (t: number) => number) => fn,
      cubic: (t: number) => t,
    },
    withSpring: (v: number) => v,
    withTiming: (v: number) => v,
    useReducedMotion: () => false,
  };
});

describe("MoneyCard", () => {
  const props = {
    monthLabel: "December",
    currentMonth: true,
    lastMonthLabel: "November",
    thisMonthPaise: 32675,
    lastMonthPaise: 33275,
  };
  it("keeps the month picker independent of both recap targets", async () => {
    const open = jest.fn();
    const pick = jest.fn();
    const ui = await render(<MoneyCard {...props} onPress={open} onPressMonth={pick} />);
    expect(ui.getByText("₹326.75")).toBeTruthy();
    expect(ui.getByText("Spent this month")).toBeTruthy();
    expect(ui.getByText("▼ ₹6 vs November")).toBeTruthy();
    expect(ui.queryByText(/Daily|refund|pending|Day |Owed/)).toBeNull();
    expect(ui.queryByLabelText("Hide amounts")).toBeNull();
    await fireEvent.press(ui.getByLabelText("Choose month, December"));
    expect(pick).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    await fireEvent.press(ui.getByLabelText("Spent this month: ₹326.75"));
    await fireEvent.press(ui.getByLabelText("Open monthly recap"));
    expect(open).toHaveBeenCalledTimes(2);
  });
  it("hides both amounts from sight and accessibility", async () => {
    const ui = await render(
      <HideAmountsProvider value={{ hidden: true, toggle: jest.fn() }}>
        <MoneyCard {...props} />
      </HideAmountsProvider>,
    );
    expect(ui.getByText("••••")).toBeTruthy();
    expect(ui.queryByText(/vs Nov|326/)).toBeNull();
    expect(ui.queryByLabelText(/₹/)).toBeNull();
  });
  it("omits invented context for the first month", async () => {
    const ui = await render(<MoneyCard {...props} lastMonthPaise={0} />);
    expect(ui.queryByText(/Nov|Day|days/)).toBeNull();
  });
  it("labels historical months and unchanged spending", async () => {
    const ui = await render(<MoneyCard {...props} currentMonth={false} lastMonthPaise={32675} />);
    expect(ui.getByText("Spent in December")).toBeTruthy();
    expect(ui.getByText("Same as November")).toBeTruthy();
  });
});
