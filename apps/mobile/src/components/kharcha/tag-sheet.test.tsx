import { fireEvent, render } from "@testing-library/react-native";
import type { PaymentRow } from "@/db/repo";
import { TagSheet } from "./tag-sheet";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
}));

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    BottomSheetScrollView: (props: Record<string, unknown>) =>
      React.createElement(Native.ScrollView, props, props.children as React.ReactNode),
    BottomSheetTextInput: (props: Record<string, unknown>) =>
      React.createElement(Native.TextInput, props),
  };
});

jest.mock("@/components/ui/icons", () => ({
  ChevronRight: () => null,
  ChevronLeft: () => null,
  Search: () => null,
  X: () => null,
}));

jest.mock("./merchant-avatar", () => ({
  MerchantAvatar: () => null,
}));

jest.mock("@/capture/tag-prompts", () => ({
  dismissTagPrompt: jest.fn(),
}));

jest.mock("@/capture/alerts", () => ({
  dispatchPendingAlerts: jest.fn(),
}));

jest.mock("@/hooks/use-now", () => ({
  useNow: () => 1_764_960_000_000,
}));

const samplePayment: PaymentRow = {
  id: 9,
  occurredAt: 1_764_960_000_000,
  amountPaise: 4_500,
  discountPaise: 0,
  direction: "debit",
  kind: "spend",
  status: "untagged",
  shopId: 1,
  shopName: "Chai Corner",
  accountLabel: "GPay",
  upiApp: "gpay",
  upiRef: null,
  rawPayee: null,
  rawUpiId: null,
  note: null,
  source: "manual",
  paidForName: null,
  settledAt: null,
  linkedPaymentId: null,
  transferPeerId: null,
  autoRuleId: null,
  merchant: null,
  lines: [],
};

jest.mock("@/db/provider", () => ({
  useDb: () => ({ mutate: (fn: (db: unknown) => unknown) => fn({}) }),
  useQuery: (fn: (db: unknown) => unknown) => {
    const code = fn.toString();
    if (code.includes("getPayment")) return samplePayment;
    if (code.includes("tagSuggestions")) {
      return [
        { itemId: 1, name: "Chai", category: "Food & Drinks", preselect: true },
        { itemId: 2, name: "Snacks", category: "Food & Drinks", preselect: false },
        { itemId: 3, name: "Water", category: "Groceries", preselect: false },
      ];
    }
    if (code.includes("listItems")) return [{ id: 1, name: "Chai", categoryName: "Food & Drinks" }];
    if (code.includes("itemUsage")) return new Map();
    return [];
  },
}));

describe("TagSheet", () => {
  it("renders More chip without chrome emoji '⋯' and opens All items on press", async () => {
    const ui = await render(
      <TagSheet paymentId={9} onTagged={jest.fn()} onDetails={jest.fn()} />,
    );

    expect(ui.queryByText("⋯")).toBeNull();
    const moreChip = ui.getByRole("button", { name: "More" });
    expect(moreChip).toBeTruthy();

    expect(ui.getByText("Chai")).toBeTruthy();
    expect(ui.getByText("Snacks")).toBeTruthy();
    expect(ui.getByText("Water")).toBeTruthy();
    expect(ui.getByRole("button", { name: "Split or add details" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "Paid for someone" })).toBeTruthy();
    expect(ui.getByRole("button", { name: "Skip" })).toBeTruthy();

    await fireEvent.press(moreChip);
    expect(ui.getByText("All items")).toBeTruthy();
  });
});
