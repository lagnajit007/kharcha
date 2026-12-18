import { render } from "@testing-library/react-native";
import { AppSwitch } from "./primitives";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("./icons", () => ({ Search: () => null, X: () => null }));

describe("AppSwitch", () => {
  it("uses shared theme colors for checked and unchecked states", async () => {
    const screen = await render(<AppSwitch testID="app-switch" value onValueChange={() => {}} />);
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('"onTintColor":"#12332A"');
    expect(rendered).toContain('"tintColor":"#E7EBEA"');
    expect(rendered).toContain('"thumbTintColor":"#B6F36A"');
  });
});
