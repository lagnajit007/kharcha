import { render } from "@testing-library/react-native";
import { Money } from "./money";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("./icons", () => ({ Search: () => null, X: () => null }));

describe("hero Money fit", () => {
  it("keeps large amounts on one shrink-to-fit line", async () => {
    const screen = await render(<Money paise={1_00_00_000_00} size="hero" />);
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('"numberOfLines":1');
    expect(rendered).toContain('"adjustsFontSizeToFit":true');
    expect(rendered).toContain('"minimumFontScale":0.65');
  });
});
