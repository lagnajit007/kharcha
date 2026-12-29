import { fireEvent, render } from "@testing-library/react-native";
import type { PaymentRow } from "@/db/repo";
import { InboxCard } from "./inbox-card";

const mockSwipeCallbacks: { onSwipeableOpen?: (dir: "left" | "right") => void }[] = [];

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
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
    useReducedMotion: () => false,
  };
});

jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return function MockSwipeable({
    children,
    onSwipeableOpen,
    renderLeftActions,
    renderRightActions,
  }: {
    children: React.ReactNode;
    onSwipeableOpen?: (dir: "left" | "right") => void;
    renderLeftActions?: () => React.ReactNode;
    renderRightActions?: () => React.ReactNode;
  }) {
    mockSwipeCallbacks.push({ onSwipeableOpen });
    return React.createElement(
      Native.View,
      null,
      renderLeftActions?.(),
      children,
      renderRightActions?.(),
    );
  };
});

jest.mock("@/components/ui/icons", () => ({
  ChevronRight: () => null,
  CircleCheck: () => null,
  Search: () => null,
  X: () => null,
}));

jest.mock("./merchant-avatar", () => ({
  MerchantAvatar: () => null,
}));

const sampleRow: PaymentRow = {
  id: 10,
  occurredAt: 1_764_960_000_000,
  amountPaise: 5_000,
  discountPaise: 0,
  direction: "debit",
  kind: "spend",
  status: "untagged",
  shopId: 1,
  shopName: "Ramesh Tea Stall",
  accountLabel: "SBI ••14",
  upiApp: "gpay",
  upiRef: null,
  rawPayee: null,
  rawUpiId: null,
  note: null,
  source: "sms",
  paidForName: null,
  settledAt: null,
  linkedPaymentId: null,
  transferPeerId: null,
  autoRuleId: null,
  merchant: null,
  lines: [],
};

describe("InboxCard decluttering & swipe actions", () => {
  beforeEach(() => {
    mockSwipeCallbacks.length = 0;
  });

  it("omits 'Needs review' pill and inline suggestion Chip on rows while preserving swipe, tap, and All", async () => {
    const onOpen = jest.fn();
    const onAccept = jest.fn();
    const onSkip = jest.fn();
    const onReviewAll = jest.fn();

    const ui = await render(
      <InboxCard
        total={4}
        rows={[sampleRow]}
        topSuggestion={() => ({ itemId: 7, name: "Snacks", category: "Food & Drinks" })}
        onOpen={onOpen}
        onAccept={onAccept}
        onSkip={onSkip}
        onReviewAll={onReviewAll}
      />,
    );

    expect(ui.getByText("4 to tag")).toBeTruthy();
    expect(ui.queryByText("Needs review")).toBeNull();
    // No inline suggestion chip button inside the row (the swipe left action renders plain label text, not a Chip button).
    expect(ui.queryByRole("button", { name: /Snacks/ })).toBeNull();

    // Tap row opens TagSheet / detail
    await fireEvent.press(ui.getByRole("button", { name: /Ramesh Tea Stall/ }));
    expect(onOpen).toHaveBeenCalledWith(sampleRow);

    // Tap All opens Payments -> To tag
    await fireEvent.press(ui.getByRole("button", { name: "All" }));
    expect(onReviewAll).toHaveBeenCalledTimes(1);

    // Swipe right accepts top suggestion; swipe left skips
    mockSwipeCallbacks[0]?.onSwipeableOpen?.("right");
    expect(onAccept).toHaveBeenCalledWith(sampleRow, {
      itemId: 7,
      name: "Snacks",
      category: "Food & Drinks",
    });

    mockSwipeCallbacks[0]?.onSwipeableOpen?.("left");
    expect(onSkip).toHaveBeenCalledWith(sampleRow);
  });

  it("renders calm Nothing to tag row when caught up and showWhenEmpty is true", async () => {
    const ui = await render(
      <InboxCard
        total={0}
        rows={[]}
        topSuggestion={() => null}
        onOpen={jest.fn()}
        onAccept={jest.fn()}
        showWhenEmpty
      />,
    );
    expect(ui.getByText("Nothing to tag")).toBeTruthy();
    expect(ui.queryByText("All caught up")).toBeNull();
  });
});
