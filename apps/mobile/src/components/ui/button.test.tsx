import { Text as RNText, View } from "react-native";
import { render } from "@testing-library/react-native";
import { Button } from "./primitives";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock("./icons", () => ({
  Search: () => null,
  X: () => null,
}));

function countTextNodes(node: ReturnType<Awaited<ReturnType<typeof render>>["toJSON"]>): number {
  if (!node) return 0;
  if (Array.isArray(node)) return node.reduce((sum, n) => sum + countTextNodes(n), 0);
  const self = node.type === "Text" ? 1 : 0;
  return (
    self +
    (node.children ?? []).reduce((sum, child) => sum + (typeof child === "string" ? 0 : countTextNodes(child)), 0)
  );
}

describe("Button children rendering", () => {
  it("wraps string and number children in Text", async () => {
    const strScreen = await render(<Button>Save payment</Button>);
    expect(countTextNodes(strScreen.toJSON())).toBe(1);
    expect(strScreen.getByText("Save payment")).toBeTruthy();

    const numScreen = await render(<Button>{42}</Button>);
    expect(countTextNodes(numScreen.toJSON())).toBe(1);
    expect(numScreen.getByText("42")).toBeTruthy();
  });

  it("wraps arrays consisting solely of strings or numbers in Text", async () => {
    const mixed = await render(<Button>Save · {"₹26"} owed</Button>);
    const json = mixed.toJSON();
    expect(countTextNodes(json)).toBe(1);
    const textNode = mixed.getByText("Save · ₹26 owed");
    expect(textNode.type).toBe("Text");

    const numStr = await render(<Button>{[100, " items"]}</Button>);
    expect(countTextNodes(numStr.toJSON())).toBe(1);
    expect(numStr.getByText("100 items").type).toBe("Text");
  });

  it("preserves existing rendering for React elements and mixed element arrays", async () => {
    const screen = await render(
      <Button>
        {[
          <View key="dot" testID="custom-dot" />,
          <RNText key="label" testID="custom-label">
            Custom
          </RNText>,
        ]}
      </Button>,
    );
    expect(screen.getByTestId("custom-dot")).toBeTruthy();
    expect(screen.getByTestId("custom-label")).toBeTruthy();
    expect(countTextNodes(screen.toJSON())).toBe(1);
  });
});
