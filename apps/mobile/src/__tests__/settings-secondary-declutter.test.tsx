import { fireEvent, render } from "@testing-library/react-native";
import type { PaymentRow, ShopRow } from "@/db/repo";
import Settings from "../app/settings";
import AboutScreen from "../app/about";
import OwedToMe from "../app/owed";
import Shops from "../app/shops";

const mockSetPreference = jest.fn();
let mockOwedRows: PaymentRow[] = [];
let mockCreditRows: PaymentRow[] = [];
let mockMatchedOwed: PaymentRow[] = [];
let mockShopRows: ShopRow[] = [];

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() },
  useCanGoBack: () => true,
  useSegments: () => [],
}));

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: { version: "1.0.0-rc2", android: { versionCode: 8 } },
    nativeBuildVersion: "8",
  },
}));

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: function MockSafeAreaView({ children }: { children: React.ReactNode }) {
    const RN = jest.requireActual<typeof import("react-native")>("react-native");
    return <RN.View>{children}</RN.View>;
  },
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  const MockSheet = React.forwardRef((props: { children?: React.ReactNode }, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({ present: jest.fn(), dismiss: jest.fn() }));
    return React.createElement(Native.View, null, props.children);
  });
  MockSheet.displayName = "MockSheet";
  return {
    BottomSheetBackdrop: () => null,
    BottomSheetModal: MockSheet,
    BottomSheetScrollView: Native.ScrollView,
  };
});

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: {
      View: (props: Record<string, unknown>) =>
        React.createElement(Native.View, props, props.children as React.ReactNode),
      createAnimatedComponent: (c: unknown) => c,
    },
    FadeIn: { duration: () => ({}) },
    Easing: {
      out: (fn: (t: number) => number) => fn,
      inOut: (fn: (t: number) => number) => fn,
      cubic: (t: number) => t,
    },
    useSharedValue: (v: number) => ({ value: v, get: () => v, set: jest.fn() }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withTiming: (v: number) => v,
    withSpring: (v: number) => v,
    useReducedMotion: () => false,
  };
});

jest.mock("@/components/ui/icons", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  const fn = () => null;
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === "__esModule") return true;
        if (prop === "ArrowDownLeft") {
          return function MockArrowDownLeft(props: Record<string, unknown>) {
            return React.createElement(Native.View, { testID: "owed-credit-icon", ...props });
          };
        }
        return fn;
      },
    },
  );
});

jest.mock("@/components/ui/animated-icon", () => ({
  KharchaAnimatedIcon: () => null,
}));

jest.mock("@/components/kharcha/illustrations", () => ({
  Illustration: () => null,
  IllustrationView: () => null,
}));

jest.mock("@/components/kharcha/brand-mark", () => ({
  KharchaMark: () => null,
}));

jest.mock("@/components/kharcha/merchant-avatar", () => ({
  MerchantAvatar: () => null,
}));

jest.mock("@/components/ui/theme", () => ({
  useThemePreference: () => ({ preference: "system", setPreference: mockSetPreference }),
  useThemeColors: () => jest.requireActual("@/components/ui/theme").THEME_COLORS.light,
}));

jest.mock("@/components/ui/dropdown-menu", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => React.createElement(Native.View, null, children),
    DropdownMenuContent: () => null,
    DropdownMenuItem: () => null,
    DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock("@/components/ui/alert-dialog", () => ({
  AlertDialog: () => null,
  AlertDialogAction: () => null,
  AlertDialogCancel: () => null,
  AlertDialogContent: () => null,
  AlertDialogDescription: () => null,
  AlertDialogFooter: () => null,
  AlertDialogHeader: () => null,
  AlertDialogTitle: () => null,
}));

jest.mock("@/components/ui/dialog", () => ({
  Dialog: () => null,
  DialogClose: () => null,
  DialogContent: () => null,
  DialogDescription: () => null,
  DialogFooter: () => null,
  DialogHeader: () => null,
  DialogTitle: () => null,
}));

jest.mock("@/components/payments/payments-ui", () => ({
  usePaymentsUi: () => ({
    openDetail: jest.fn(),
    notify: jest.fn(),
    isPendingDelete: () => false,
  }),
}));

jest.mock("@/lock/lock", () => ({
  TIMEOUT_CHOICES: [{ ms: 0, label: "Immediately" }],
  useLock: () => ({
    settings: { enabled: false, biometric: false, timeoutMs: 0 },
    disable: jest.fn(),
    setBiometric: jest.fn(),
    setTimeoutMs: jest.fn(),
  }),
}));

jest.mock("@/capture/capture-provider", () => ({
  useCapture: () => ({ enabled: false, stopCapture: jest.fn() }),
}));

jest.mock("@/capture/sms", () => ({
  hasSmsPermission: () => false,
  setSmsEnabled: jest.fn(),
}));

jest.mock("@/capture/notifications", () => ({
  clearNotificationQueue: jest.fn(),
  setNotificationsEnabled: jest.fn(),
}));

jest.mock("@/capture/background", () => ({
  stopBackgroundCapture: jest.fn(),
  unregisterBackgroundCapture: jest.fn(),
}));

jest.mock("@/capture/share", () => ({
  clearAllTransientCaptureState: jest.fn(() => true),
}));

jest.mock("@/hooks/use-purge-messages", () => ({
  usePurgeMessages: () => jest.fn(),
}));

jest.mock("@/hooks/use-undoable-merge", () => ({
  useUndoableMerge: () => ({ pendingHiddenIds: [], scheduleMerge: jest.fn() }),
}));

jest.mock("@/hooks/use-now", () => ({
  useNow: () => 1_764_960_000_000,
}));

jest.mock("@/db/provider", () => ({
  useDb: () => ({ db: {}, mutate: jest.fn() }),
  useQuery: (fn: (db: unknown) => unknown) => {
    const code = fn.toString();
    if (code.includes("listOwedToMe")) return { rows: mockOwedRows, totalPaise: 0 };
    if (code.includes("listShopDetails")) return mockShopRows;
    if (code.includes("listPayments")) return mockCreditRows;
    if (code.includes("matchingOwedForCredit")) {
      return mockMatchedOwed.map((target) => ({ credit: mockCreditRows[0], target }));
    }
    if (code.includes("getSetting")) return "0";
    return [];
  },
}));

describe("Settings, About, Owed, and Shops decluttering contracts", () => {
  jest.setTimeout(15_000);
  beforeEach(() => {
    jest.clearAllMocks();
    mockOwedRows = [];
    mockCreditRows = [];
    mockMatchedOwed = [];
    mockShopRows = [];
  });

  it("Settings uses theme SegmentedControl and removes duplicate top backup card and update check", async () => {
    const ui = await render(<Settings />);

    expect(ui.queryByText("Stored only on this phone")).toBeNull();
    expect(ui.queryByText("Check for updates")).toBeNull();
    expect(ui.getByText("Backup and restore")).toBeTruthy();

    await fireEvent.press(ui.getByRole("tab", { name: "Dark" }));
    expect(mockSetPreference).toHaveBeenCalledWith("dark");
  });

  it("About omits duplicate bottom Send feedback and Backup and restore buttons", async () => {
    const ui = await render(<AboutScreen />);

    expect(ui.getByText("Check for updates")).toBeTruthy();
    expect(ui.queryByRole("button", { name: "Send feedback" })).toBeNull();
    expect(ui.queryByRole("button", { name: "Backup and restore" })).toBeNull();
  });

  it("Owed omits duplicate All settled header on empty state and uses Money hero when populated", async () => {
    const ui = await render(<OwedToMe />);
    expect(ui.getAllByText("All settled")).toHaveLength(1);
    expect(ui.queryByLabelText("₹0")).toBeNull();

    mockOwedRows = [
      {
        id: 11,
        occurredAt: 1_764_960_000_000,
        amountPaise: 25_000,
        discountPaise: 0,
        direction: "debit",
        kind: "paid_for_other",
        status: "tagged",
        shopId: 1,
        shopName: "Cafe",
        accountLabel: "GPay",
        upiApp: "gpay",
        upiRef: null,
        rawPayee: null,
        rawUpiId: null,
        note: null,
        source: "manual",
        paidForName: "Asha",
        settledAt: null,
        linkedPaymentId: null,
        transferPeerId: null,
        autoRuleId: null,
        merchant: null,
        lines: [],
      },
    ];

    await ui.rerender(<OwedToMe />);
    expect(ui.getByLabelText("₹250")).toBeTruthy();
    expect(ui.getByText("1 person owes you")).toBeTruthy();
  });

  it("Owed incoming-credit icon tile pairs text-on-lime (never text-neem) inside bg-lime", async () => {
    const targetRow: PaymentRow = {
      id: 12,
      occurredAt: 1_764_960_000_000,
      amountPaise: 15_000,
      discountPaise: 0,
      direction: "debit",
      kind: "paid_for_other",
      status: "tagged",
      shopId: 1,
      shopName: "Cafe",
      accountLabel: "GPay",
      upiApp: "gpay",
      upiRef: null,
      rawPayee: null,
      rawUpiId: null,
      note: null,
      source: "manual",
      paidForName: "Asha",
      settledAt: null,
      linkedPaymentId: null,
      transferPeerId: null,
      autoRuleId: null,
      merchant: null,
      lines: [],
    };
    mockOwedRows = [targetRow];
    mockCreditRows = [{ ...targetRow, id: 13, direction: "credit", kind: "reimbursable", shopName: "Asha" }];
    mockMatchedOwed = [targetRow];

    const ui = await render(<OwedToMe />);
    const icon = ui.getByTestId("owed-credit-icon");
    expect(icon.props.className).toContain("text-on-lime");
    expect(icon.props.className).not.toContain("text-neem");
    expect(icon.parent?.props.className).toContain("bg-lime");
  });

  it("Shops removes duplicate featured top card and header Merge button", async () => {
    mockShopRows = [
      {
        id: 1,
        displayName: "Chai Point",
        aliases: [],
        upiIds: ["chaipoint@okaxis"],
        payments: 3,
        merchantKind: "business",
        identityBrandKey: null,
        logoUri: null,
        bundledKey: null,
        cacheKey: null,
        verifiedDomain: null,
        logoStatus: null,
        userConfirmed: false,
      },
      {
        id: 2,
        displayName: "Metro Mart",
        aliases: [],
        upiIds: [],
        payments: 1,
        merchantKind: "business",
        identityBrandKey: null,
        logoUri: null,
        bundledKey: null,
        cacheKey: null,
        verifiedDomain: null,
        logoStatus: null,
        userConfirmed: false,
      },
    ];

    const ui = await render(<Shops />);
    expect(ui.getAllByText("Chai Point")).toHaveLength(1);
    expect(ui.queryByRole("button", { name: "Merge" })).toBeNull();
  });
});
