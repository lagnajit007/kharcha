import { fireEvent, render } from "@testing-library/react-native";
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
  expect(ui.queryByLabelText("PhonePe")).toBeNull();
  await fireEvent.press(ui.getByLabelText("UPI"));
  expect(ui.getByLabelText("PhonePe").props.accessibilityState.selected).toBe(true);
});

it("keeps the draft while opening and closing the keypad", async () => {
  const done = jest.fn();
  const ui = await render(<PaymentForm onDone={done} />);
  expect(ui.queryByLabelText("Backspace")).toBeNull();
  await fireEvent.press(ui.getByLabelText("Amount 0 rupees"));
  await fireEvent.press(ui.getByLabelText("4"));
  await fireEvent.press(ui.getByLabelText("0"));
  await fireEvent.press(ui.getByLabelText("Amount 40 rupees"));
  expect(ui.queryByLabelText("Backspace")).toBeNull();
  expect(ui.getByLabelText("Amount 40 rupees")).toBeTruthy();
  expect(done).not.toHaveBeenCalled();
});

it("supports inline note entry and exposes Date and Split items controls", async () => {
  const ui = await render(<PaymentForm onDone={jest.fn()} />);
  const noteInput = ui.getByLabelText("Note");
  await fireEvent.changeText(noteInput, "Chai with friends");
  expect(ui.getByDisplayValue("Chai with friends")).toBeTruthy();
  expect(ui.getByLabelText("Date: Today")).toBeTruthy();
  expect(ui.getByLabelText("Split into multiple items")).toBeTruthy();
});

it("renders Close button, item emojis, and >=48dp bg-lime Paid via / UPI app pills", async () => {
  const onCancel = jest.fn();
  const ui = await render(<PaymentForm onDone={jest.fn()} onCancel={onCancel} />);

  await fireEvent.press(ui.getByRole("button", { name: "Close" }));
  expect(onCancel).toHaveBeenCalledTimes(1);

  expect(ui.getByText("Chai")).toBeTruthy();
  expect(ui.getByText("☕")).toBeTruthy();

  const upiTab = ui.getByRole("tab", { name: "UPI" });
  expect(upiTab.props.accessibilityState.selected).toBe(true);
  expect(upiTab.props.className).toContain("bg-lime");
  expect(upiTab.props.className).toContain("min-h-10");
  expect(upiTab.props.className).toContain("min-w-12");
  expect(upiTab.props.hitSlop).toEqual({ top: 4, bottom: 4 });

  const gpayBtn = ui.getByRole("button", { name: "GPay" });
  expect(gpayBtn.props.accessibilityState.selected).toBe(true);
  expect(gpayBtn.props.className).toContain("bg-lime");
  expect(gpayBtn.props.hitSlop).toEqual({ top: 4, bottom: 4 });

  await fireEvent.press(ui.getByRole("button", { name: "PhonePe" }));
  expect(ui.getByRole("button", { name: "PhonePe" }).props.className).toContain("bg-lime");
});
