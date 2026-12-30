import { fireEvent, render } from "@testing-library/react-native";
import type { PaymentRow } from "@/db/repo";
import Home from "../app/(tabs)/index";
import Payments from "../app/(tabs)/payments";
import Items from "../app/(tabs)/items";

let mockHomeTotalPayments = 3;
let mockBackupReminder = false;
let mockPaymentsAny = true;
let mockPaymentsRows: PaymentRow[] = [];
let mockItemsTaggedCount = 8;

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() },
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => ({}),
  useCanGoBack: () => true,
  useSegments: () => [],
}));

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: function MockSafeAreaView({ children }: { children: React.ReactNode }) {
    const RN = jest.requireActual<typeof import("react-native")>("react-native");
    return <RN.View>{children}</RN.View>;
  },
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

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
    FadeOut: { duration: () => ({}) },
    LinearTransition: { duration: () => ({}) },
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

jest.mock("react-native-gesture-handler", () => {
  const React = jest.requireActual("react");
  const chain = () => {
    const obj: Record<string, unknown> = {};
    const self = () => obj;
    for (const k of ["enabled", "activeOffsetX", "failOffsetY", "onUpdate", "onEnd", "minDuration", "onStart"]) {
      obj[k] = self;
    }
    return obj;
  };
  return {
    Gesture: {
      Pan: chain,
      LongPress: chain,
      Simultaneous: () => ({}),
    },
    GestureDetector: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  };
});

jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return function MockSwipeable({ children }: { children: React.ReactNode }) {
    return React.createElement(Native.View, null, children);
  };
});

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
    BottomSheetTextInput: (props: Record<string, unknown>) => React.createElement(Native.TextInput, props),
    BottomSheetView: (props: Record<string, unknown>) =>
      React.createElement(Native.View, props, props.children as React.ReactNode),
    BottomSheetModal: MockSheet,
  };
});

jest.mock("@shopify/flash-list", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    FlashList: React.forwardRef(function MockFlashList(
      { data, renderItem, ListEmptyComponent }: {
        data: unknown[];
        renderItem: (info: { item: unknown; index: number }) => React.ReactNode;
        ListEmptyComponent?: React.ReactNode;
      },
      ref: React.Ref<unknown>,
    ) {
      React.useImperativeHandle(ref, () => ({ scrollToOffset: jest.fn() }));
      if (!data.length && ListEmptyComponent) return <Native.View>{ListEmptyComponent}</Native.View>;
      return (
        <Native.View>
          {data.map((item, index) => (
            <Native.View key={index}>{renderItem({ item, index })}</Native.View>
          ))}
        </Native.View>
      );
    }),
  };
});

jest.mock("@/components/ui/icons", () => {
  const fn = () => null;
  return new Proxy(
    {},
    {
      get: (_target, prop) => (prop === "__esModule" ? true : fn),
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

jest.mock("@/components/kharcha/brand-lockup", () => ({
  BrandLockup: () => null,
}));

jest.mock("@/components/kharcha/merchant-avatar", () => ({
  MerchantAvatar: () => null,
}));

jest.mock("@/components/ui/bottom-sheet", () => ({
  AppBottomSheetModal: ({ children }: { children?: React.ReactNode }) => {
    const RN = jest.requireActual<typeof import("react-native")>("react-native");
    return <RN.View>{children}</RN.View>;
  },
}));

jest.mock("@/components/ui/dropdown-menu", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => React.createElement(Native.View, null, children),
    DropdownMenuContent: () => null,
    DropdownMenuItem: () => null,
    DropdownMenuSeparator: () => null,
    DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock("@/components/ui/PressableSpring", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    Control: Native.Pressable,
    PressableSpring: Native.Pressable,
    Reveal: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
    SpringControls: React.createContext(true),
  };
});

jest.mock("@/components/navigation/dock", () => {
  const React = jest.requireActual("react");
  return {
    useDockPadding: () => 96,
    FilterVisibility: React.createContext(jest.fn()),
  };
});

jest.mock("@/components/period/month-period", () => ({
  useMonthPeriod: () => ({
    monthOffset: 0,
    isSwitchingMonth: false,
    openMonthPicker: jest.fn(),
  }),
}));

jest.mock("@/components/payments/payments-ui", () => ({
  usePaymentsUi: () => ({
    sheetOpen: false,
    openAdd: jest.fn(),
    openDetail: jest.fn(),
    openEdit: jest.fn(),
    openDuplicate: jest.fn(),
    scheduleDelete: jest.fn(),
    notify: jest.fn(),
    isPendingDelete: () => false,
  }),
}));

jest.mock("@/hooks/use-now", () => ({
  useNow: () => Date.parse("2026-12-07T10:00:00+05:30"),
}));

jest.mock("@/hooks/use-delayed-loading", () => ({
  useDelayedLoading: () => false,
}));

jest.mock("@/capture/capture-provider", () => ({
  useCapture: () => ({ enabled: false }),
}));

jest.mock("@/capture/sms", () => ({
  batteryRestricted: () => false,
  hasSmsPermission: () => false,
  openBatterySettings: jest.fn(),
}));

jest.mock("@/capture/balance-gap", () => ({
  dismissBalanceGap: jest.fn(),
  listPendingBalanceGaps: () => [],
}));

jest.mock("@/capture/tag-prompts", () => ({
  dismissTagPrompt: jest.fn(),
  readPromptSettings: () => ({ quietStartHour: 22, quietEndHour: 8 }),
}));

jest.mock("@/lib/backup-reminder", () => ({
  BACKUP_REMINDER_DISMISSED_AT_KEY: "backup.dismissedAt",
  BACKUP_REMINDED_AT_KEY: "backup.remindedAt",
  shouldShowBackupReminder: () => mockBackupReminder,
}));

jest.mock("@/lib/home-feed", () => ({
  excludeToTagFromRecent: (rows: PaymentRow[]) => rows,
  listHomeNotices: ({ showBackupReminder }: { showBackupReminder: boolean }) =>
    showBackupReminder ? ["backupReminder"] : [],
  pickHomeNotice: ({ showBackupReminder }: { showBackupReminder: boolean }) =>
    showBackupReminder ? "backupReminder" : null,
  shouldShowSmsGapBanner: () => false,
  shouldShowSwipeHint: () => false,
  SMS_GAP_DISMISSED_AT_KEY: "capture.smsGapDismissedAt",
}));

const mockSamplePayment: PaymentRow = {
  id: 1,
  occurredAt: Date.parse("2026-12-07T09:00:00+05:30"),
  amountPaise: 12_000,
  discountPaise: 0,
  direction: "debit",
  kind: "spend",
  status: "untagged",
  shopId: 1,
  shopName: "Cafe Coffee",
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
  useDb: () => ({ db: {}, mutate: jest.fn() }),
  useQuery: (fn: (db: unknown) => unknown) => {
    const code = `${fn.name} ${fn.toString()}`;
    if (code.includes("getHomeSnapshot")) {
      return {
        totalPayments: mockHomeTotalPayments,
        summary: {
          thisMonthPaise: 50_000,
          lastMonthPaise: 40_000,
          refundPaise: 0,
          hasHistoryBeforePrevious: false,
          refundsExceedSpend: false,
          recent: [mockSamplePayment],
          topCategories: [{ id: 1, name: "Food & Drinks", totalPaise: 50_000 }],
          topItems: [{ id: 1, name: "Coffee", categoryName: "Food & Drinks", totalPaise: 50_000, count: 2, qty: 2 }],
        },
        prevSummary: null,
        toTagCount: 1,
        toTagRaw: [mockSamplePayment],
        tops: new Map(),
        owed: { rows: [], totalPaise: 0 },
        gapSignals: { manualCount: 0, latestSmsAt: 0, smsEnabledAt: 0, dismissedAt: 0 },
      };
    }
    if (code.includes("new Map")) return new Map();
    if (code.includes("countTaggedPayments")) return mockItemsTaggedCount;
    if (code.includes("countPayments")) return mockHomeTotalPayments;
    if (code.includes("monthSummary")) {
      return {
        thisMonthPaise: 50_000,
        lastMonthPaise: 40_000,
        refundPaise: 0,
        hasHistoryBeforePrevious: false,
        refundsExceedSpend: false,
        recent: [mockSamplePayment],
        topCategories: [{ id: 1, name: "Food & Drinks", totalPaise: 50_000 }],
        topItems: [{ id: 1, name: "Coffee", categoryName: "Food & Drinks", totalPaise: 50_000, count: 2, qty: 2 }],
      };
    }
    if (code.includes("countToTag")) return 1;
    if (code.includes("listToTag")) return [mockSamplePayment];
    if (code.includes("tagSuggestions")) return [];
    if (code.includes("listOwedToMe")) return { rows: [], totalPaise: 0 };
    if (code.includes("getSmsGapSignals")) {
      return { manualCount: 0, latestSmsAt: 0, smsEnabledAt: 0, dismissedAt: 0 };
    }
    if (code.includes("listPayments")) {
      if (code.includes("{}, 1")) return mockPaymentsAny;
      return mockPaymentsRows;
    }
    if (code.includes("listDailySpendTotals")) return { "2026-12-07": 12_000 };
    if (code.includes("listShops")) return [];
    if (code.includes("listCategories")) return [{ id: 1, name: "Food & Drinks" }];
    if (code.includes("listItems")) return [{ id: 1, name: "Coffee", categoryName: "Food & Drinks", unit: "cup" }];
    if (code.includes("itemBreakdowns")) {
      return {
        totalSpendPaise: 50_000,
        deliveryHandlingPaise: 0,
        byItem: [{ id: 1, name: "Coffee", categoryName: "Food & Drinks", totalPaise: 50_000, count: 2, qty: 2 }],
        byCategory: [{ id: 1, name: "Food & Drinks", totalPaise: 50_000, count: 2 }],
        byShop: [],
        byApp: [],
      };
    }
    if (code.includes("listGoalsWithProgress")) {
      return [
        {
          id: 9,
          name: "Food & Drinks",
          itemId: null,
          categoryId: 1,
          categoryName: "Food & Drinks",
          spentPaise: 40_000,
          limitPaise: 50_000,
          count: 2,
          limitCount: null,
        },
      ];
    }
    if (code.includes("select(")) return { total: 50_000, count: 2, previous: 40_000 };
    if (code.includes("getSetting")) return "0";
    return [];
  },
}));

describe("Main tab decluttering & deduplication contracts", () => {
  jest.setTimeout(15_000);
  beforeEach(() => {
    jest.clearAllMocks();
    mockHomeTotalPayments = 3;
    mockBackupReminder = true;
    mockPaymentsAny = true;
    mockPaymentsRows = [mockSamplePayment];
    mockItemsTaggedCount = 8;
  });

  it("Home removes duplicate 4-circle shortcuts, shows Recap affordance, and keeps the backup action quiet", async () => {
    const ui = await render(<Home />);

    // Populated Home shows the Home title (no brand lockup)
    expect(ui.getByRole("header", { name: "Home" })).toBeTruthy();

    // No 4-circle duplicate shortcut strip
    expect(ui.queryByRole("button", { name: "Add" })).toBeNull();
    expect(ui.queryByRole("button", { name: "Tag" })).toBeNull();
    expect(ui.queryByRole("button", { name: "Shops" })).toBeNull();

    // MoneyCard explicit Recap affordance
    expect(ui.getByRole("button", { name: "Open monthly recap" })).toBeTruthy();

    // The reminder uses a text action.
    const backupBtn = ui.getByRole("button", { name: "Back up now" });
    expect(ui.getByRole("button", { name: "Dismiss backup reminder" })).toBeTruthy();
    expect(backupBtn.props.className).not.toContain("bg-lime");
  });

  it("Home empty state hides MoneyCard, month picker, and Spent this month", async () => {
    mockHomeTotalPayments = 0;
    const emptyUi = await render(<Home />);
    expect(emptyUi.getByRole("header", { name: "Home" })).toBeTruthy();
    expect(emptyUi.queryByText(/Spent this month/i)).toBeNull();
    expect(emptyUi.queryByRole("button", { name: /Choose month/ })).toBeNull();
    expect(emptyUi.queryByRole("button", { name: /Hide amounts/ })).toBeNull();
    expect(emptyUi.getByText(/Add a payment manually|Add payment/)).toBeTruthy();
  });

  it("Payments hides Settings, Back, month picker, and Filters when completely empty", async () => {
    mockPaymentsAny = false;
    const emptyUi = await render(<Payments />);
    expect(emptyUi.queryByRole("button", { name: /Settings/ })).toBeNull();
    expect(emptyUi.queryByRole("button", { name: "Go back" })).toBeNull();
    expect(emptyUi.queryByRole("button", { name: /Choose month/ })).toBeNull();
    expect(emptyUi.queryByRole("button", { name: /Filters/ })).toBeNull();
    expect(emptyUi.getByText("No payments yet")).toBeTruthy();

    mockPaymentsAny = true;
    const ui = await render(<Payments />);
    expect(ui.queryByRole("button", { name: /Settings/ })).toBeNull();
    expect(ui.queryByRole("button", { name: "Go back" })).toBeNull();
    expect(ui.getByRole("button", { name: "Choose month, December" })).toBeTruthy();
    expect(ui.queryByRole("tab", { name: "To tag" })).toBeNull();
    expect(ui.getByRole("button", { name: "Filters" })).toBeTruthy();
  });

  it("Items unlocks at 1 tagged payment with a quiet hint until 5, and omits RecapGroup clutter", async () => {
    mockItemsTaggedCount = 0;
    const emptyUi = await render(<Items />);
    expect(emptyUi.queryByRole("button", { name: /Choose month/ })).toBeNull();

    mockItemsTaggedCount = 2;
    const earlyUi = await render(<Items />);
    expect(earlyUi.getByRole("button", { name: "Choose month, December" })).toBeTruthy();
    expect(earlyUi.getByText(/Tag 3 more payments for fuller trends/)).toBeTruthy();

    mockItemsTaggedCount = 8;
    const ui = await render(<Items />);
    expect(ui.getByRole("button", { name: "Choose month, December" })).toBeTruthy();
    expect(ui.queryByText(/for fuller trends/)).toBeNull();
    expect(ui.queryByText("Monthly recap")).toBeNull();
    expect(ui.queryByText(/Tag .* more/)).toBeNull();
    expect(ui.queryByText("Manage items")).toBeNull();
    expect(ui.queryByText("Prompts")).toBeNull();
    expect(ui.queryByText("🎯")).toBeNull();

    await fireEvent.press(ui.getByRole("button", { name: "Search items" }));
    expect(ui.getByPlaceholderText("Search items")).toBeTruthy();
    await fireEvent.press(ui.getByRole("button", { name: "Close search" }));
    expect(ui.queryByPlaceholderText("Search items")).toBeNull();
  });
});
