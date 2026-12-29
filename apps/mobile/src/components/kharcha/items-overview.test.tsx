import { fireEvent, render } from "@testing-library/react-native";
import { HideAmountsProvider } from "../ui/hide-amounts";
import { ItemsHeader, TaggedSpend, BreakdownLine, RecapGroup } from "./items-overview";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("../ui/icons", () => ({
  ArrowDown: () => null,
  ArrowUp: () => null,
  Calendar: () => null,
  ChartColumn: () => null,
  ChevronDown: () => null,
  ChevronRight: () => null,
  Coffee: () => null,
  Eye: () => null,
  EyeOff: () => null,
}));

const summary = { total: 642050, count: 42, previous: 573250 };
const row = {
  key: 1,
  label: "Coffee",
  fill: "bg-cat-food",
  totalPaise: 144000,
  countLabel: "24 cups",
  sharePct: 22,
  onPress: jest.fn(),
  goal: { spent: 144000, limit: 150000, byCount: false },
};

it("shows the selected month and comparison and opens the month picker", async () => {
  const pick = jest.fn();
  const ui = await render(
    <>
      <ItemsHeader month="December" pick={pick} />
      <TaggedSpend summary={summary} items={6} fees={24500} prior="Nov" tag={jest.fn()} open={jest.fn()} />
    </>,
  );
  expect(ui.getByText("+12% vs Nov")).toBeTruthy();
  expect(ui.queryByText(/fees/)).toBeNull();
  await fireEvent.press(ui.getByText("View details"));
  expect(ui.getByText("6 items · ₹245 fees")).toBeTruthy();
  await fireEvent.press(ui.getByText("Hide details"));
  expect(ui.queryByText(/fees/)).toBeNull();
  expect(ui.getByText("Tagged spend · 42 txns")).toBeTruthy();
  expect(ui.getByLabelText("₹6,420.50")).toBeTruthy();
  expect(ui.queryByText(/Opens payments to tag/)).toBeNull();
  expect(ui.queryByLabelText(/Opens payments to tag/)).toBeNull();
  await fireEvent.press(ui.getByLabelText("Choose month, December"));
  expect(pick).toHaveBeenCalledTimes(1);
});

it("masks the summary and goal and suppresses monetary comparisons", async () => {
  const toggle = jest.fn();
  const ui = await render(
    <HideAmountsProvider value={{ hidden: true, toggle }}>
      <TaggedSpend summary={summary} items={6} fees={24500} prior="Nov" tag={jest.fn()} open={jest.fn()} />
      <BreakdownLine row={row} />
    </HideAmountsProvider>,
  );
  expect(ui.queryByText(/6,420|1,440|1,500|vs Nov/)).toBeNull();
  expect(ui.queryByLabelText(/1,440|1,500|6,420/)).toBeNull();
  await fireEvent.press(ui.getByText("View details"));
  expect(ui.queryByText(/245/)).toBeNull();
  await fireEvent.press(ui.getByLabelText("Show amounts"));
  expect(toggle).toHaveBeenCalledTimes(1);
});

it("keeps the goal and the original item action together", async () => {
  const ui = await render(<BreakdownLine row={row} />);
  expect(ui.getByText("96% limit")).toBeTruthy();
  expect(ui.getByText("₹1,440 of ₹1,500 cap")).toBeTruthy();
  await fireEvent.press(ui.getByRole("button"));
  expect(row.onPress).toHaveBeenCalledTimes(1);
});

it("shows a tagging action only for outstanding payments", async () => {
  const tag = jest.fn();
  const ui = await render(<RecapGroup month="December" tag={tag} remaining={3} fees={24500} recap={jest.fn()} />);
  await fireEvent.press(ui.getByText("Tag 3 more"));
  expect(tag).toHaveBeenCalledTimes(1);
  await ui.rerender(<RecapGroup month="December" tag={tag} remaining={0} fees={0} recap={jest.fn()} />);
  expect(ui.queryByText(/Tag .* more/)).toBeNull();
});
