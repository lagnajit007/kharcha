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
  const fixedNow = Date.parse("2026-12-07T10:00:00+05:30");

  it("keeps the private summary, reveal and month actions independent", async () => {
    const open = jest.fn();
    const reveal = jest.fn();
    const pick = jest.fn();
    const screen = await render(
      <MoneyCard monthLabel="December" lastMonthLabel="November" thisMonthPaise={123456789}
        lastMonthPaise={100000} amountsHidden now={fixedNow} onToggleHideAmounts={reveal}
        onPressMonth={pick} onPress={open} />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Show amounts" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose month, December" }));
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(pick).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: /Spent in December: amount hidden/ }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("shows comparison delta pill and month picker pill when prior history exists", async () => {
    const onMonth = jest.fn();
    const screen = await render(
      <MoneyCard
        monthLabel="November"
        lastMonthLabel="October"
        thisMonthPaise={150_000}
        lastMonthPaise={100_000}
        now={fixedNow}
        onPress={jest.fn()}
        onPressMonth={onMonth}
      />,
    );

    expect(screen.getByText("Spent in November")).toBeTruthy();
    expect(screen.getByText("▲ ₹500 vs Oct")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Choose month, November" }));
    expect(onMonth).toHaveBeenCalledTimes(1);
  });

  it("shows Day X of Y in the first month instead of 'First month on Kharcha'", async () => {
    const screen = await render(
      <MoneyCard
        monthLabel="December"
        lastMonthLabel="November"
        thisMonthPaise={100_000}
        lastMonthPaise={0}
        now={fixedNow}
        currentMonth
      />,
    );

    expect(screen.getByText("Spent in December")).toBeTruthy();
    expect(screen.getByText("Day 7 of 31")).toBeTruthy();
    expect(screen.queryByText(/First month on Kharcha/)).toBeNull();
  });

  it("masks Hero amount and invokes hide-amounts toggle when tapped", async () => {
    const onToggle = jest.fn();
    const screen = await render(
      <MoneyCard
        monthLabel="December"
        lastMonthLabel="November"
        thisMonthPaise={150_000}
        lastMonthPaise={100_000}
        amountsHidden
        onToggleHideAmounts={onToggle}
        now={fixedNow}
        currentMonth
      />,
    );

    expect(screen.getByText("••••")).toBeTruthy();
    expect(screen.getByText("▲ vs Nov")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show amounts" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("keeps refund note, daily avg, owed strip, and month action accessible together", async () => {
    const onOwed = jest.fn();
    const onMonth = jest.fn();
    const screen = await render(
      <MoneyCard
        monthLabel="December"
        lastMonthLabel="November"
        thisMonthPaise={32675}
        lastMonthPaise={33300}
        refundPaise={100}
        owedTotalPaise={25000}
        owedCount={2}
        onPressOwed={onOwed}
        onPressMonth={onMonth}
        now={fixedNow}
        currentMonth
      />,
    );

    expect(screen.getByText("Includes ₹1 refunds")).toBeTruthy();
    expect(screen.getByText("Daily avg")).toBeTruthy();
    expect(screen.getByText("2 pending splits")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /Owed to you: ₹250, 2 pending/ }));
    expect(onOwed).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Choose month, December" }));
    expect(onMonth).toHaveBeenCalledTimes(1);
  });

  it("hides Owed to you when settled and renders Recap affordance only when onPress is provided", async () => {
    const onRecap = jest.fn();
    const screen = await render(
      <MoneyCard
        monthLabel="December"
        lastMonthLabel="November"
        thisMonthPaise={50000}
        lastMonthPaise={40000}
        owedTotalPaise={0}
        owedCount={0}
        onPress={onRecap}
        now={fixedNow}
        currentMonth
      />,
    );

    expect(screen.queryByText("Owed to you")).toBeNull();
    expect(screen.queryByText("All settled")).toBeNull();
    const recapBtn = screen.getByRole("button", { name: "Open monthly recap" });
    const recapLabel = screen.getByText("Recap");
    expect(recapLabel.props.numberOfLines).toBe(1);
    expect(recapLabel.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.35);
    expect(recapBtn.parent?.parent?.props.className).toContain("flex-wrap");
    await fireEvent.press(recapBtn);
    expect(onRecap).toHaveBeenCalledTimes(1);

    await screen.rerender(
      <MoneyCard
        monthLabel="December"
        lastMonthLabel="November"
        thisMonthPaise={50000}
        lastMonthPaise={40000}
        owedTotalPaise={15000}
        owedCount={1}
        now={fixedNow}
        currentMonth
      />,
    );

    expect(screen.getByText("Owed to you")).toBeTruthy();
    expect(screen.getByText("1 pending split")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open monthly recap" })).toBeNull();
  });
});
