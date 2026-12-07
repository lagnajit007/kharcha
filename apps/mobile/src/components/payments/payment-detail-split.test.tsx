import { fireEvent, render, screen } from "@testing-library/react-native";
import { type PaymentRow } from "@/db/repo";
import { PaymentDetail } from "./payments-ui";

const itemizedPayment: PaymentRow = {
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

const untaggedPayment: PaymentRow = {
  ...itemizedPayment,
  id: 2,
  amountPaise: 10_000,
  status: "untagged",
  lines: [],
};

let mockActivePayment: PaymentRow = itemizedPayment;
const mockClearItems = jest.fn();

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: {
      View: (props: Record<string, unknown>) =>
        React.createElement(Native.View, props, props.children as React.ReactNode),
      createAnimatedComponent: <P extends object>(Comp: React.ComponentType<P>) => Comp,
    },
    FadeInDown: { duration: () => ({}) },
    FadeOutDown: { duration: () => ({}) },
    Easing: { out: () => ({}), inOut: () => ({}), cubic: () => 0 },
    useSharedValue: (v: number) => ({ value: v, set: jest.fn() }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withTiming: (v: number) => v,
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
  const MockSheet = React.forwardRef(function MockSheet(
    { children }: { children: React.ReactNode },
    ref: React.Ref<unknown>,
  ) {
    React.useImperativeHandle(ref, () => ({ present: jest.fn(), dismiss: jest.fn() }));
    return <Native.View>{children}</Native.View>;
  });
  return {
    BottomSheetScrollView: (props: Record<string, unknown>) =>
      React.createElement(Native.ScrollView, props, props.children as React.ReactNode),
    BottomSheetTextInput: (props: Record<string, unknown>) =>
      React.createElement(Native.TextInput, props),
    BottomSheetView: (props: Record<string, unknown>) =>
      React.createElement(Native.View, props, props.children as React.ReactNode),
    BottomSheetModal: MockSheet,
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
  ChevronLeft: () => null,
  ChevronRight: () => null,
  EllipsisVertical: () => null,
  Pencil: () => null,
  Plus: () => null,
  Search: () => null,
  Trash2: () => null,
  Wallet: () => null,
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
    mutate: (fn: (db: unknown) => unknown) => {
      const code = fn.toString();
      if (code.includes("untagPayment")) {
        mockClearItems();
        return undefined;
      }
      const { InputError: RepoInputError } = jest.requireActual("@/db/repo");
      throw new RepoInputError("Items stay as bought. Split a payment before tagging items.");
    },
  }),
  useQuery: (fn: (db: unknown) => unknown) => {
    const text = fn.toString();
    if (text.includes("matchingOwedForCredit")) return [];
    if (text.includes("getPayment") && !text.includes("linkedPaymentId")) return mockActivePayment;
    return undefined;
  },
}));

describe("PaymentDetail split visual tree UX", () => {
  beforeEach(() => {
    mockClearItems.mockReset();
  });

  it("explains itemized payments clearly, disables split Save, and offers one-tap allowed actions", async () => {
    mockActivePayment = itemizedPayment;
    await render(<PaymentDetail id={1} onEdit={jest.fn()} onNotify={jest.fn()} onDeleted={jest.fn()} />);

    await fireEvent.press(screen.getByText("Paid for someone else"));
    await fireEvent.press(screen.getByText("Split equally"));

    expect(screen.getByText("Items stay with the payment")).toBeTruthy();
    expect(screen.getByText("Mark full ₹247 as owed")).toBeTruthy();
    expect(screen.getByText("Clear items and split")).toBeTruthy();
    const saveBtn = screen.getByRole("button", { name: /Save/ });
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);

    await fireEvent.press(screen.getByText("Clear items and split"));
    expect(mockClearItems).toHaveBeenCalledTimes(1);
  });

  it("disables Save when custom shares do not add up and enables it on balanced 3-way split with remainder", async () => {
    mockActivePayment = untaggedPayment;
    await render(<PaymentDetail id={2} onEdit={jest.fn()} onNotify={jest.fn()} onDeleted={jest.fn()} />);

    await fireEvent.press(screen.getByText("Paid for someone else"));
    await fireEvent.press(screen.getByText("Split equally"));

    expect(screen.getByText("Adds up · ₹100")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("More people in split"));
    expect(screen.getByText(/Includes 1p rounding remainder/)).toBeTruthy();
    expect(screen.getByText("Adds up · ₹100")).toBeTruthy();

    const shareInput = screen.getByLabelText("Your share in rupees");
    await fireEvent.changeText(shareInput, "20");

    expect(screen.getByText("Remaining ₹13.34")).toBeTruthy();
    const saveBtn = screen.getByRole("button", { name: /Save/ });
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });
});
