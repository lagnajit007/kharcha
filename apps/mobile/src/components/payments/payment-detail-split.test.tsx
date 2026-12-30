import { HideAmountsProvider } from "../ui/hide-amounts";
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
    Default: {},
    FadeIn: { duration: () => ({}) },
    FadeInDown: { duration: () => ({}) },
    FadeOutDown: { duration: () => ({}) },
    LinearTransition: { duration: () => ({}) },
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
    if (text.includes("listShops")) return [{ id: 1, displayName: "Nidhi", aliases: [] }];
    if (text.includes("matchingOwedForCredit")) return [];
    if (text.includes("getPayment")) {
      if (text.includes("linkedPaymentId")) return mockActivePayment.linkedPaymentId ? itemizedPayment : undefined;
      return mockActivePayment;
    }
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
    await fireEvent.press(screen.getByRole("tab", { name: "Equal" }));

    expect(screen.getByText("Items stay with the payment")).toBeTruthy();
    expect(screen.getByText("Mark full ₹247 as owed")).toBeTruthy();
    expect(screen.getByText("Clear items and split")).toBeTruthy();
    const saveBtn = screen.getByRole("button", { name: /Save/ });
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);

    await fireEvent.press(screen.getByText("Clear items and split"));
    expect(mockClearItems).toHaveBeenCalledTimes(1);
  });

  it("shows Linear-style tree with pre-filled payee, balances Custom split to All assigned, and rejects negative numbers", async () => {
    mockActivePayment = untaggedPayment;
    await render(<PaymentDetail id={2} onEdit={jest.fn()} onNotify={jest.fn()} onDeleted={jest.fn()} />);

    await fireEvent.press(screen.getByText("Paid for someone else"));
    expect(screen.getByRole("button", { name: "Beta QA Cafe, owes 100 rupees, double-tap to edit" })).toBeTruthy();

    await fireEvent.press(screen.getByRole("tab", { name: "Equal" }));
    expect(screen.getByText("All assigned")).toBeTruthy();

    await fireEvent.press(screen.getByText("+ Add person"));
    expect(screen.getByText("All assigned")).toBeTruthy();

    await fireEvent.press(screen.getByRole("tab", { name: "Custom" }));
    const shareInput = screen.getByLabelText("Your share in rupees");
    await fireEvent.changeText(shareInput, "-20");
    // Negative sign is stripped to "20", leaving ₹13.34 unassigned
    expect(screen.getByText("₹13.34 left to assign")).toBeTruthy();
    const saveBtn = screen.getByRole("button", { name: /Save/ });
    expect(saveBtn.props.accessibilityState?.disabled).toBe(true);
  });

  it("shows circular Delete button beside Edit instead of Payment actions menu, and opens split inline", async () => {
    mockActivePayment = itemizedPayment;
    const onEdit = jest.fn();
    const onDeleted = jest.fn();
    await render(<PaymentDetail id={1} onEdit={onEdit} onNotify={jest.fn()} onDeleted={onDeleted} />);

    expect(screen.queryByRole("button", { name: "Payment actions" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Delete payment" }));
    expect(onDeleted).toHaveBeenCalledWith(itemizedPayment);

    await fireEvent.press(screen.getByText("+ Split into items"));
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.getByText("Save split")).toBeTruthy();
    expect(screen.getByText("Cancel")).toBeTruthy();
  });

  it("shows Edit split for 2+ item payments and lets users remove a row while keeping remaining amount", async () => {
    mockActivePayment = {
      ...itemizedPayment,
      id: 3,
      lines: [
        { id: 10, itemId: 2, itemName: "Coffee", amountPaise: 14_700, qty: 1 },
        { id: 11, itemId: 3, itemName: "Cookie", amountPaise: 10_000, qty: 1 },
      ],
    };
    const onEdit = jest.fn();
    await render(<PaymentDetail id={3} onEdit={onEdit} onNotify={jest.fn()} onDeleted={jest.fn()} />);

    await fireEvent.press(screen.getByText("Edit split"));
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.getByText("Save split")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: /Remove .*Cookie/ }));
    expect(screen.queryByRole("button", { name: /Remove .*Coffee/ })).toBeNull();
    expect(screen.getByDisplayValue("147")).toBeTruthy();
  });
});

it("uses the credit token for the full signed refund without a duplicate label", async () => {
  mockActivePayment = { ...untaggedPayment, direction: "credit", kind: "refund", amountPaise: 100 };
  await render(
    <PaymentDetail id={2} onEdit={jest.fn()} onNotify={jest.fn()} onDeleted={jest.fn()} />,
  );
  expect(screen.getAllByText("Refund")).toHaveLength(1);
  expect(screen.getByText("+\u20b91").props.className).toContain("text-credit");
});

it("keeps the original payment private in the linked refund caption", async () => {
  mockActivePayment = { ...untaggedPayment, direction: "credit", kind: "refund", amountPaise: 100, linkedPaymentId: 1 };
  await render(
    <HideAmountsProvider value={{ hidden: true, toggle: jest.fn() }}>
      <PaymentDetail id={2} onEdit={jest.fn()} onNotify={jest.fn()} onDeleted={jest.fn()} />
    </HideAmountsProvider>,
  );
  expect(screen.getByText(/Refund for payment to Beta QA Cafe/)).toBeTruthy();
  expect(screen.queryByText(/\u20b9[0-9]/)).toBeNull();
});
