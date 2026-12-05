import { fireEvent, render, screen } from "@testing-library/react-native";
import { type PaymentRow } from "@/db/repo";
import { PaymentDetail } from "./payments-ui";

const mockPayment: PaymentRow = {
  id: 1,
  occurredAt: 1_764_960_000_000,
  amountPaise: 24_700,
  discountPaise: 0,
  direction: "debit",
  kind: "spend",
  status: "tagged",
  shopId: 1,
  shopName: "Beta QA Cafe",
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
  merchant: {
    shopId: 1,
    displayName: "Beta QA Cafe",
    merchantKind: "business",
    logoUri: null,
    bundledKey: null,
    cacheKey: null,
    domain: null,
    logoStatus: null,
    userConfirmed: false,
  },
  lines: [{ id: 10, itemId: 2, itemName: "Coffee", amountPaise: 24_700, qty: 1 }],
};

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: {
      View: (props: Record<string, unknown>) =>
        React.createElement(Native.View, props, props.children as React.ReactNode),
    },
    FadeInDown: { duration: () => ({}) },
    FadeOutDown: { duration: () => ({}) },
    Easing: { out: () => ({}), inOut: () => ({}), cubic: {} },
    useReducedMotion: () => false,
  };
});

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useSegments: () => [],
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    BottomSheetScrollView: (props: Record<string, unknown>) =>
      React.createElement(Native.ScrollView, props, props.children as React.ReactNode),
    BottomSheetTextInput: (props: Record<string, unknown>) =>
      React.createElement(Native.TextInput, props),
    BottomSheetModal: () => null,
    BottomSheetBackdrop: () => null,
  };
});

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("@/components/ui/icons", () => ({
  Check: () => null,
  Pencil: () => null,
  Plus: () => null,
  Search: () => null,
  Trash2: () => null,
  X: () => null,
}));

jest.mock("@/components/kharcha/merchant-avatar", () => ({
  MerchantAvatar: () => null,
}));

jest.mock("@/components/kharcha/receipt-edge", () => ({
  ReceiptEdge: () => null,
}));

jest.mock("@/hooks/use-now", () => ({
  useNow: () => 1_764_960_000_000,
}));

jest.mock("@/db/provider", () => ({
  useDb: () => ({
    db: {},
    mutate: () => {
      const { InputError: RepoInputError } = jest.requireActual("@/db/repo");
      throw new RepoInputError("Items stay as bought. Split a payment before tagging items.");
    },
  }),
  useQuery: (fn: (db: unknown) => unknown) => {
    const text = fn.toString();
    if (text.includes("matchingOwedForCredit")) return [];
    if (text.includes("getPayment") && !text.includes("linkedPaymentId")) return mockPayment;
    return undefined;
  },
}));

describe("PaymentDetail split guard error", () => {
  it("shows the InputError message while the split form remains open", async () => {
    await render(
      <PaymentDetail id={1} onEdit={jest.fn()} onNotify={jest.fn()} onDeleted={jest.fn()} />,
    );

    await fireEvent.press(screen.getByText("Paid for someone else"));
    await fireEvent.press(screen.getByText("Group split"));
    await fireEvent.press(screen.getByText("Save · ₹123.50 owed"));

    expect(screen.getByText("Items stay as bought. Split a payment before tagging items.")).toBeTruthy();
  });
});
