import { fireEvent, render } from "@testing-library/react-native";
import { PickerSheet } from "./PickerSheet";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  const MockSheet = React.forwardRef((props: { children?: React.ReactNode }, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({ present: jest.fn(), dismiss: jest.fn() }));
    return <RN.View>{props.children}</RN.View>;
  });
  MockSheet.displayName = "MockSheet";
  return {
    BottomSheetBackdrop: () => null,
    BottomSheetModal: MockSheet,
    BottomSheetScrollView: RN.ScrollView,
    BottomSheetTextInput: RN.TextInput,
  };
});
jest.mock("./icons", () => ({ Check: () => null, Search: () => null, X: () => null }));

it("filters items, returns the chosen key and clears search on close", async () => {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const options = Array.from({ length: 9 }, (_, i) => ({ value: String(i), label: `Item ${i}` }));
  const picker = (open: boolean) => (
    <PickerSheet title="Items" open={open} options={options} onSelect={onSelect} onClose={onClose} />
  );
  const screen = await render(picker(false));
  expect(screen.queryByText("Item 1")).toBeNull();
  await screen.rerender(picker(true));
  await fireEvent.changeText(screen.getByLabelText(/Search Items/i), "item 4");
  expect(screen.queryByText("Item 1")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Items, Item 4" }));
  expect(onSelect).toHaveBeenCalledWith("4");
  expect(onClose).toHaveBeenCalledTimes(1);
  await screen.rerender(picker(false));
  await screen.rerender(picker(true));
  expect(screen.getByText("Item 1")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Close Items"));
  expect(onClose).toHaveBeenCalledTimes(2);
  expect(onSelect).toHaveBeenCalledTimes(1);
});
