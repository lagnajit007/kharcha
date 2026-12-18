import { Text as RNText, View } from "react-native";
import * as Haptics from "expo-haptics";
import { fireEvent, render } from "@testing-library/react-native";
import { Button, FieldMessage } from "./primitives";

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

describe("Button feedback", () => {
  it("lets a save action own its success feedback", async () => {
    const save = jest.fn();
    const enter = jest.fn();
    const exit = jest.fn();
    jest.clearAllMocks();
    const screen = await render(
      <Button haptic={false} onPressIn={enter} onPressOut={exit} onPress={save}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button");
    await fireEvent(button, "pressIn");
    await fireEvent(button, "pressOut");
    expect(save).not.toHaveBeenCalled();
    expect(enter).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
    await fireEvent.press(button);
    expect(save).toHaveBeenCalledTimes(1);
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  });

  it("blocks repeat submissions while saving", async () => {
    const save = jest.fn();
    const screen = await render(
      <Button loading onPress={save}>
        Saving
      </Button>,
    );
    await fireEvent.press(screen.getByRole("button"));
    expect(save).not.toHaveBeenCalled();
  });
});

it("announces guidance politely and reserves alerts for errors", async () => {
  const ui = await render(<FieldMessage>Choose a shop</FieldMessage>);
  expect(ui.getByText("Choose a shop").props.accessibilityLiveRegion).toBe("polite");
  expect(ui.queryByRole("alert")).toBeNull();
  await ui.rerender(<FieldMessage error>Try again</FieldMessage>);
  expect(ui.getByRole("alert")).toHaveTextContent("Try again");
});
