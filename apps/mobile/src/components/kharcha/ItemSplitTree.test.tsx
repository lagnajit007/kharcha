import { fireEvent, render } from "@testing-library/react-native";
import { ItemSplitTree } from "./ItemSplitTree";

jest.mock("@gorhom/bottom-sheet", () => {
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    BottomSheetTextInput: function MockSheetInput(props: object) {
      return <RN.TextInput {...props} />;
    },
  };
});

jest.mock("@/components/ui/icons", () => ({
  Check: () => null,
  X: () => null,
}));

jest.mock("@/components/ui/theme", () => ({
  useThemeColors: () => ({
    text: "#101511",
    textMuted: "#5B655E",
    textFaint: "#97A099",
    neem: "#12332A",
    sindoor: "#E5484D",
  }),
}));

describe("Spec 04 ItemSplitTree UI", () => {
  it("renders parent row, indented child rows, text helpers, and ₹0 neem state", async () => {
    const onSplitEqually = jest.fn();
    const onFillRemainder = jest.fn();
    const onAddItem = jest.fn();
    const onChangeAmount = jest.fn();

    const { getByText, getByLabelText } = await render(
      <ItemSplitTree
        editable
        shopLabel="Blue Bottle"
        totalPaise={10_000}
        rows={[
          { key: "id:1", label: "Coffee", qty: 1, amountText: "50" },
          { key: "id:2", label: "Snacks", qty: 1, amountText: "50" },
        ]}
        status={{ state: "ok", diff: 0 }}
        onChangeAmount={onChangeAmount}
        onSplitEqually={onSplitEqually}
        onFillRemainder={onFillRemainder}
        onAddItem={onAddItem}
      />,
    );

    expect(getByText("Blue Bottle")).toBeTruthy();
    expect(getByText("Left to assign ₹0")).toBeTruthy();
    await fireEvent.press(getByLabelText("Split equally"));
    expect(onSplitEqually).toHaveBeenCalledTimes(1);
    await fireEvent.press(getByLabelText("Fill last with remainder"));
    expect(onFillRemainder).toHaveBeenCalledTimes(1);
    await fireEvent.press(getByLabelText("Add item to split"));
    expect(onAddItem).toHaveBeenCalledTimes(1);
    fireEvent.changeText(getByLabelText("Amount for Coffee"), "ab60.5");
    expect(onChangeAmount).toHaveBeenCalledWith("id:1", "60.5");

    const coffeeInput = getByLabelText("Amount for Coffee");
    expect(coffeeInput.props.className).toContain("min-h-12");
    expect(coffeeInput.props.className).not.toContain("min-h-11");
    const splitRow = coffeeInput.parent?.parent;
    expect(splitRow?.props.className).toContain("flex-wrap");
    expect(splitRow?.props.className).toContain("min-h-12");
  });

  it("shows remove buttons only when 2+ rows exist and calls onRemoveItem", async () => {
    const onRemoveItem = jest.fn();
    const { getByLabelText, queryByLabelText, rerender } = await render(
      <ItemSplitTree
        editable
        shopLabel="Blue Bottle"
        totalPaise={10_000}
        rows={[
          { key: "id:1", label: "Coffee", qty: 1, amountText: "50" },
          { key: "id:2", label: "Snacks", qty: 1, amountText: "50" },
        ]}
        status={{ state: "ok", diff: 0 }}
        onChangeAmount={jest.fn()}
        onRemoveItem={onRemoveItem}
      />,
    );

    await fireEvent.press(getByLabelText("Remove Snacks"));
    expect(onRemoveItem).toHaveBeenCalledWith("id:2");

    await rerender(
      <ItemSplitTree
        editable
        shopLabel="Blue Bottle"
        totalPaise={10_000}
        rows={[{ key: "id:1", label: "Coffee", qty: 1, amountText: "50" }]}
        status={{ state: "left", diff: 5_000 }}
        onChangeAmount={jest.fn()}
        onRemoveItem={onRemoveItem}
      />,
    );
    expect(queryByLabelText("Remove Coffee")).toBeNull();
  });
});
