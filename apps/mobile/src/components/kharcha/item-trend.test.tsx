import { fireEvent, render } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { HideAmountsProvider } from "@/components/ui/hide-amounts";
import { ItemTrend } from "./item-trend";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/components/ui/icons", () => ({ Search: () => null, X: () => null }));

const anchor = Date.parse("2026-01-01T00:00:00+05:30");
const points = Array.from({ length: 6 }, (_, i) => ({ offset: i - 5, totalPaise: 100 * i + 25 }));

it("moves across the year boundary and ticks only on changes", async () => {
  const ui = await render(<ItemTrend points={points} anchor={anchor} />);
  const chart = ui.getByRole("adjustable");
  expect(chart.props.accessibilityValue.text).toBe("January 2026, 5 rupees and 25 paise");
  await fireEvent(chart, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
  await fireEvent(chart, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
  expect(chart.props.accessibilityValue.text).toBe("December 2025, 4 rupees and 25 paise");
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
});

it("keeps the tooltip and spoken amount private while scrubbing", async () => {
  const ui = await render(
    <HideAmountsProvider value={{ hidden: true, toggle: jest.fn() }}>
      <ItemTrend points={points} anchor={anchor} />
    </HideAmountsProvider>,
  );
  const chart = ui.getByRole("adjustable");
  await fireEvent(chart, "layout", { nativeEvent: { layout: { width: 300 } } });
  await fireEvent(chart, "touchStart", { nativeEvent: { locationX: 220, locationY: 40 } });
  await fireEvent(chart, "touchMove", { nativeEvent: { locationX: 0, locationY: 42 } });
  expect(chart.props.accessibilityValue.text).toBe("August 2025, amount hidden");
  expect(ui.queryByText(/₹/)).toBeNull();
});

it("omits the chart for an empty six-month period", async () => {
  const ui = await render(<ItemTrend points={points.map((p) => ({ ...p, totalPaise: 0 }))} anchor={anchor} />);
  expect(ui.queryByRole("adjustable")).toBeNull();
  expect(ui.getByText(/No spending/)).toBeTruthy();
});

it("selects the latest point when an empty series loads and stays in range when it shrinks", async () => {
  const ui = await render(<ItemTrend points={[]} anchor={anchor} />);
  await ui.rerender(<ItemTrend points={points} anchor={anchor} />);
  expect(ui.getByRole("adjustable").props.accessibilityValue.now).toBe(5);
  await fireEvent(ui.getByRole("adjustable"), "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
  await ui.rerender(<ItemTrend points={points.slice(0, 2)} anchor={anchor} />);
  expect(ui.getByRole("adjustable").props.accessibilityValue.now).toBe(1);
});
