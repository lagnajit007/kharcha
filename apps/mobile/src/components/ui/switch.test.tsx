import { render } from "@testing-library/react-native";
import { PreviewTheme, THEME_COLORS } from "./theme";
import { AppSwitch } from "./primitives";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("./icons", () => ({ Search: () => null, X: () => null }));

describe("AppSwitch", () => {
  it.each(["light", "dark"] as const)("distinguishes the %s thumb from the track in both states", async (mode) => {
    const colors = THEME_COLORS[mode];
    for (const value of [false, true]) {
      const screen = await render(
        <PreviewTheme value={mode}>
          <AppSwitch value={value} onValueChange={() => {}} />
        </PreviewTheme>,
      );
      const thumb = value ? colors.switchThumbOn : colors.textMuted;
      expect(thumb).not.toBe(value ? colors.neem : colors.border);
      expect(JSON.stringify(screen.toJSON())).toContain(`"thumbTintColor":"${thumb}"`);
      await screen.unmount();
    }
  });

  it("uses shared theme colors for checked and unchecked states", async () => {
    const screen = await render(<AppSwitch testID="app-switch" value onValueChange={() => {}} />);
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('"onTintColor":"#12332A"');
    expect(rendered).toContain('"tintColor":"#E7EBEA"');
    expect(rendered).toContain('"thumbTintColor":"#B6F36A"');
  });
});
