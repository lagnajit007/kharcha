import { fireEvent, render } from "@testing-library/react-native";
import { ItemSplitTree } from "./ItemSplitTree";

jest.mock("react-native-reanimated", () => {
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: {
      View: RN.View,
      createAnimatedComponent: <P extends object>(Component: React.ComponentType<P>) => Component,
    },
    Easing: { out: (fn: (value: number) => number) => fn, cubic: (value: number) => value },
    useSharedValue: (initial: number) => {
      const shared: { value: number; set: (next: number) => void } = {
        value: initial,
        set(next) {
          shared.value = next;
        },
      };
      return shared;
    },
    useAnimatedStyle: (worklet: () => object) => worklet(),
    withSpring: (value: number) => value,
    withTiming: (value: number) => value,
    useReducedMotion: () => false,
  };
});

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/theme/motion", () => ({
  useMotion: () => ({ reduced: false, pressScale: 0.98, duration: { press: 120 }, easing: (value: number) => value }),
}));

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
  });
});
