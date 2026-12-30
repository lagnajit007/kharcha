import { HideAmountsProvider } from "../ui/hide-amounts";
import { render, fireEvent } from "@testing-library/react-native";
import { AmountInput } from "./amount-input";
import { SplitProgress } from "./split-progress";
import { studioPayments } from "../ui/studio-data";
import { PaymentReceipt } from "./payment-receipt";
import { TransactionRow } from "../kharcha/transaction-row";

jest.mock("@gorhom/bottom-sheet", () => ({ BottomSheetTextInput: jest.requireActual("react-native").TextInput }));
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("../ui/icons", () => ({ Search: () => null, X: () => null, Store: () => null }));
jest.mock("../kharcha/receipt-edge", () => ({ ReceiptEdge: () => null }));
jest.mock("../kharcha/merchant-avatar", () => ({ MerchantAvatar: () => null }));

it("keeps an unfinished decimal and forwards Next without saving", async () => {
  const change = jest.fn(),
    next = jest.fn();
  const ui = await render(<AmountInput value="12." onChangeText={change} onNext={next} />);
  const input = ui.getByLabelText("Amount");
  expect(input.props.value).toBe("12.");
  await fireEvent.changeText(input, "12.05");
  expect(change).toHaveBeenCalledWith("12.05");
  await fireEvent(input, "submitEditing");
  expect(next).toHaveBeenCalledTimes(1);
});
it("shows the real overage even when the visual track is full", async () => {
  const ui = await render(<SplitProgress target={1100} status={{ state: "over", diff: 1 }} />);
  expect(ui.getByText("₹11.01 of ₹11")).toBeTruthy();
  expect(ui.getByRole("progressbar").props.accessibilityValue.now).toBe(1100);
});
it("preserves row identity and precise values when a row is recycled", async () => {
  const rows = studioPayments(1700000000000);
  expect(new Set(rows.map((p) => p.id)).size).toBe(300);
  const open = jest.fn();
  const ui = await render(<TransactionRow payment={rows[2]} onPress={open} />);
  expect(ui.getByText("₹12,34,56,789.01")).toBeTruthy();
  await ui.rerender(<TransactionRow payment={rows[3]} onPress={open} />);
  await fireEvent.press(ui.getByRole("button"));
  expect(open).toHaveBeenCalledWith(rows[3]);
  expect(ui.getByText("+₹550")).toBeTruthy();
  await ui.rerender(<PaymentReceipt payment={rows[3]} now={1700000000000} />);
  expect(ui.getByText("Received from")).toBeTruthy();
  expect(ui.getByText("+₹550")).toBeTruthy();
});

it("includes the receipt date visually and for TalkBack outside a day group", async () => {
  const payment = studioPayments(1700000000000)[0];
  const ui = await render(<TransactionRow payment={payment} dateLabel="Tue, 14 Nov" onPress={jest.fn()} />);
  expect(ui.getByText(/^Tue, 14 Nov · /)).toBeTruthy();
  expect(ui.getByRole("button").props.accessibilityLabel).toContain("Tue, 14 Nov · ");
});

it("reports the remaining split and keeps masked values out of the progress bar", async () => {
  const split = <SplitProgress target={10000} status={{ state: "left", diff: 2500 }} />;
  const ui = await render(split);
  expect(ui.getByText("Left to assign ₹25")).toBeTruthy();
  expect(ui.getByRole("progressbar").props.accessibilityValue.now).toBe(7500);
  await ui.rerender(<HideAmountsProvider value={{ hidden: true, toggle: jest.fn() }}>{split}</HideAmountsProvider>);
  expect(ui.queryByText(/₹/)).toBeNull();
  expect(ui.getByRole("progressbar").props.accessibilityValue).toEqual({ text: "Amount left to assign" });
});

it.each([false, true])("keeps the gutter inside the transaction press target (compact=%s)", async (compact) => {
  const payment = studioPayments(1700000000000)[0];
  const ui = await render(<TransactionRow compact={compact} payment={payment} onPress={jest.fn()} />);
  const row = ui.getByRole("button");
  expect(row.props.className).toContain(compact ? "px-3" : "px-4");
  expect(row.props.className).toContain("active:bg-surface-muted");
  expect(row.parent?.props.className).not.toMatch(/px-/);
});
