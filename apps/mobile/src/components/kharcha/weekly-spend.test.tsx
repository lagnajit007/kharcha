import { render, fireEvent } from "@testing-library/react-native";
import { HideAmountsProvider } from "@/components/ui/hide-amounts";
import { WeeklySpend } from "./weekly-spend";

const now = Date.parse("2026-12-02T15:00:00+05:30");
const chart = <WeeklySpend now={now} offset={0} totals={{ "2026-12-01": 12345 }} />;

it("selects an elapsed day, including zero-spend days", async () => {
  const ui = await render(chart);
  expect(ui.getAllByRole("button")).toHaveLength(2);
  expect(ui.getByText(/· ₹0$/)).toBeTruthy();
  await fireEvent.press(ui.getByRole("button", { name: /₹123.45/ }));
  expect(ui.getByText(/· ₹123.45$/)).toBeTruthy();
});

it("auto-shifts to the latest active 7-day window when the last 7 days are zero", async () => {
  const lateMonth = Date.parse("2026-12-30T15:00:00+05:30");
  const ui = await render(
    <WeeklySpend now={lateMonth} offset={0} totals={{ "2026-12-18": 4075, "2026-12-20": 12000 }} />,
  );
  expect(ui.getByText(/Dec 14–20 · Latest activity/)).toBeTruthy();
  expect(ui.getByText(/· ₹120$/)).toBeTruthy();
  expect(ui.getByText("₹160.75")).toBeTruthy();
});

it("hides both bar heights and spoken values", async () => {
  const ui = await render(
    <HideAmountsProvider value={{ hidden: true, toggle: jest.fn() }}>{chart}</HideAmountsProvider>,
  );
  expect(ui.queryByLabelText(/₹/)).toBeNull();
  expect(ui.queryByText(/₹/)).toBeNull();
  expect(ui.queryByRole("button")).toBeNull();
});
