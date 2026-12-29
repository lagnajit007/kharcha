import { Text as RNText, View } from "react-native";
import { render } from "@testing-library/react-native";
import { Empty } from "./primitives";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("./icons", () => ({ Search: () => null, X: () => null }));

describe("Empty state", () => {
  it("keeps decorative artwork out of the spoken empty-state message", async () => {
    const ui = await render(<Empty illustration="searchNoResults" title="No matches" body="Try another name." />);
    expect(ui.getByText("No matches")).toBeTruthy();
    expect(
      ui.getByTestId("illustration-searchNoResults", { includeHiddenElements: true }).props.importantForAccessibility,
    ).toBe("no-hide-descendants");
  });

  it("renders the state description and its available action", async () => {
    const screen = await render(
      <Empty
        layout="centered"
        title="No payments found"
        body="Try another shop name, item, or amount."
        action={<RNText>Clear</RNText>}
        icon={<View testID="empty-icon" />}
      />,
    );

    expect(screen.getByText("No payments found")).toBeTruthy();
    expect(screen.getByText("Try another shop name, item, or amount.")).toBeTruthy();
    expect(screen.getByText("Clear")).toBeTruthy();
    expect(screen.getByTestId("empty-icon")).toBeTruthy();
  });
});
