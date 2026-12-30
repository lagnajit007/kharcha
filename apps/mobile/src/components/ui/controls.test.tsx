import { render, fireEvent } from "@testing-library/react-native";
import { QuantityStepper, SegmentedControl } from "./primitives";
import { THEME_COLORS } from "./theme";
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("./icons", () => ({ Search: () => null, X: () => null }));
it("keeps the active tab stable and sends only a new selection", async () => {
  const change = jest.fn();
  const ui = await render(
    <SegmentedControl
      options={[
        { id: undefined, label: "All" },
        { id: "untagged", label: "To tag" },
      ]}
      value={undefined}
      onChange={change}
    />,
  );
  await fireEvent.press(ui.getByRole("tab", { name: "All", selected: true }));
  await fireEvent.press(ui.getByRole("tab", { name: "To tag" }));
  expect(change.mock.calls).toEqual([["untagged"]]);
});
it("respects payment limits without imposing the same maximum on receipts", async () => {
  const change = jest.fn();
  const step = (value: number, max?: number) => (
    <QuantityStepper value={value} max={max} label="Tea" onChange={change} />
  );
  const ui = await render(step(1, 99));
  await fireEvent.press(ui.getByLabelText("Decrease quantity for Tea"));
  await ui.rerender(step(99, 99));
  await fireEvent.press(ui.getByLabelText("Increase quantity for Tea"));
  expect(change).not.toHaveBeenCalled();
  await ui.rerender(step(99));
  await fireEvent.press(ui.getByLabelText("Increase quantity for Tea"));
  expect(change.mock.calls).toEqual([[1]]);
});
function luminance(hex: string) {
  const linear = (i: number) => {
    const n = parseInt(hex.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return linear(1) * 0.2126 + linear(3) * 0.7152 + linear(5) * 0.0722;
}
it.each(["light", "dark"] as const)("keeps %s text legible on all neutral surfaces", (mode) => {
  const c = THEME_COLORS[mode];
  for (const fg of [c.text, c.textMuted, c.textFaint, c.neem, c.sindoor, c.credit]) {
    for (const bg of [c.surface, c.surfaceRaised, c.surfaceMuted, c.canvas]) {
      const a = luminance(fg),
        b = luminance(bg);
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it.each(["light", "dark"] as const)("keeps %s dock, switches and delta labels readable", (mode) => {
  const c = THEME_COLORS[mode];
  for (const [fg, bg] of [
    [c.switchThumbOn, c.neem],
    [c.textMuted, c.border],
    [c.text, c.dock],
    [c.inactive, c.dock],
    [c.onLime, c.lime],
    [c.neem, c.deltaUp],
    [c.neem, c.deltaDown],
  ]) {
    const a = luminance(fg),
      b = luminance(bg);
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

it.each(["light", "dark"] as const)("keeps %s overview text legible across the gradient", (mode) => {
  const c = THEME_COLORS[mode];
  for (const fg of [c.text, c.textMuted, c.neem, c.credit]) {
    for (const bg of [c.overviewStart, c.overviewMiddle, c.canvas]) {
      const a = luminance(fg), b = luminance(bg);
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  }
});
