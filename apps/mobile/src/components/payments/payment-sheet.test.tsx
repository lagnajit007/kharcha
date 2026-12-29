import { BackHandler } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { PaymentForm } from "./payment-sheet";

jest.mock("expo-crypto", () => ({ randomUUID: () => "test-draft" }));
jest.mock("expo-haptics", () => ({ selectionAsync: async () => {} }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock("@gorhom/bottom-sheet", () => {
  const { ScrollView, TextInput, View } = jest.requireActual("react-native");
  return { BottomSheetScrollView: ScrollView, BottomSheetTextInput: TextInput, BottomSheetView: View };
});
jest.mock("@/components/ui/bottom-sheet", () => ({ AppBottomSheetModal: () => null }));
jest.mock("@/capture/alerts", () => ({ dispatchPendingAlerts: jest.fn() }));
jest.mock("@/db/provider", () => ({
  useDb: () => ({ db: {}, mutate: jest.fn() }),
  useQuery: (read: (db: object) => unknown) => read({}),
}));
jest.mock("@/db/repo", () => ({
  listShops: () => [],
  listItems: () => [
    { id: 1, name: "Chai", categoryName: "Food & Drinks" },
    { id: 2, name: "Bus", categoryName: "Travel" },
  ],
  getSetting: () => "gpay",
}));

it("keeps the selected UPI app when switching to cash and back", async () => {
  const ui = await render(<PaymentForm onDone={jest.fn()} />);
  await fireEvent.press(ui.getByLabelText("PhonePe"));
  await fireEvent.press(ui.getByLabelText("Cash"));
  expect(ui.getByLabelText("Cash").props.accessibilityState.selected).toBe(true);
  await fireEvent.press(ui.getByLabelText("PhonePe"));
  expect(ui.getByLabelText("PhonePe").props.accessibilityState.selected).toBe(true);
});

it("keeps the draft while opening and closing the keypad", async () => {
  const done = jest.fn();
  const ui = await render(<PaymentForm onDone={done} />);
  expect(ui.getByLabelText("Backspace")).toBeTruthy();
  await fireEvent.press(ui.getByLabelText("4"));
  await fireEvent.press(ui.getByLabelText("0"));
  await fireEvent.press(ui.getByLabelText("Amount 40 rupees"));
  expect(ui.queryByLabelText("Backspace")).toBeNull();
  expect(ui.getByLabelText("Amount 40 rupees")).toBeTruthy();
  expect(done).not.toHaveBeenCalled();
});

it("supports inline note entry and exposes Date and Split items controls", async () => {
  const ui = await render(<PaymentForm onDone={jest.fn()} />);
  await fireEvent.press(ui.getByLabelText("Payment details"));
  const noteInput = ui.getByLabelText("Note");
  await fireEvent.changeText(noteInput, "Chai with friends");
  expect(ui.getByDisplayValue("Chai with friends")).toBeTruthy();
  expect(ui.getByLabelText("Date: Today")).toBeTruthy();
  expect(ui.getByLabelText("Split into multiple items")).toBeTruthy();
});

it("opens required details before saving, preserves entered data and offers accessible methods", async () => {
  const onCancel = jest.fn();
  const ui = await render(<PaymentForm onDone={jest.fn()} onCancel={onCancel} />);
  expect(ui.queryByLabelText("Paid to")).toBeNull();
  const gpay = ui.getByRole("button", {name: "GPay"});
  expect(gpay.props.accessibilityState.selected).toBe(true);
  expect(gpay.props.className).toContain("min-h-12");
  await fireEvent.press(ui.getByLabelText("4"));
  await fireEvent.press(ui.getByText("Add shop to continue"));
  expect(ui.queryByLabelText("Backspace")).toBeNull();
  await fireEvent.changeText(ui.getByLabelText("Paid to"), "Market");
  expect(ui.getByText("Chai")).toBeTruthy();
  await fireEvent.press(ui.getByLabelText("Payment details"));
  expect(ui.getByText("Market")).toBeTruthy();
  await fireEvent.press(ui.getByLabelText("Payment details"));
  expect(ui.getByDisplayValue("Market")).toBeTruthy();
  await fireEvent.press(ui.getByLabelText("Close"));
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("consumes Android Back only while the keypad is open and keeps the draft", async () => {
  const subscribe = jest.spyOn(BackHandler, "addEventListener");
  try {
    const cancel = jest.fn();
    const ui = await render(<PaymentForm onDone={jest.fn()} onCancel={cancel} />);
    await fireEvent.press(ui.getByLabelText("4"));
    const back = subscribe.mock.calls.at(-1)![1];
    await act(async () => {
      expect(back({ type: "hardwareBackPress", timeStamp: 1 })).toBe(true);
    });
    expect(ui.queryByLabelText("Backspace")).toBeNull();
    expect(ui.getByLabelText("Amount 4 rupees").props.accessibilityState.expanded).toBe(false);
    expect(cancel).not.toHaveBeenCalled();
  } finally {
    subscribe.mockRestore();
  }
});
