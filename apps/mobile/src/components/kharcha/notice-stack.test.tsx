import { fireEvent, render } from "@testing-library/react-native";
import { NoticeStack, type NoticeStackItem } from "./notice-stack";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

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
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    useSharedValue: (v: number) => ({ value: v, get: () => v, set: jest.fn() }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withTiming: (v: number, _cfg?: unknown, cb?: (finished: boolean) => void) => {
      cb?.(true);
      return v;
    },
    withSpring: (v: number) => v,
    useReducedMotion: () => true,
  };
});

jest.mock("@/components/ui/icons", () => ({
  X: () => null,
}));

jest.mock("@/theme/motion", () => ({
  duration: { exit: 200, enter: 300, fade: 150 },
  easing: { emphasizedAccel: (t: number) => t, emphasizedDecel: (t: number) => t, standard: (t: number) => t },
  spring: { crisp: { damping: 24, stiffness: 320, mass: 0.9 } },
  useMotion: () => ({ reduced: true }),
}));

describe("NoticeStack", () => {
  it("renders nothing when items is empty", async () => {
    const ui = await render(<NoticeStack items={[]} />);
    expect(ui.toJSON()).toBeNull();
  });

  it("shows only the front notice when collapsed and advances on dismiss", async () => {
    const dismissA = jest.fn();
    const dismissB = jest.fn();
    const items: NoticeStackItem[] = [
      { id: "a", title: "No bank SMS captured lately", dismissLabel: "Dismiss SMS", onDismiss: dismissA },
      { id: "b", title: "No encrypted backup yet", dismissLabel: "Dismiss backup", onDismiss: dismissB },
    ];
    const ui = await render(<NoticeStack items={items} />);
    expect(ui.getByText("No bank SMS captured lately")).toBeTruthy();
    expect(ui.queryByText("No encrypted backup yet")).toBeNull();
    expect(ui.getByText("2 notices · hold to view all")).toBeTruthy();

    await fireEvent.press(ui.getByLabelText("Dismiss SMS"));
    expect(dismissA).toHaveBeenCalledTimes(1);
    expect(ui.getByText("No encrypted backup yet")).toBeTruthy();
    expect(ui.queryByText(/hold to view all/)).toBeNull();
  });

  it("expands vertically when tapping the stacked notice hint", async () => {
    const items: NoticeStackItem[] = [
      { id: "a", title: "First notice", dismissLabel: "Dismiss first", onDismiss: jest.fn() },
      { id: "b", title: "Second notice", dismissLabel: "Dismiss second", onDismiss: jest.fn() },
    ];
    const ui = await render(<NoticeStack items={items} />);
    await fireEvent.press(ui.getByLabelText("2 notices, tap or hold to view all"));
    expect(ui.getByText("2 notices")).toBeTruthy();
    expect(ui.getByText("Second notice")).toBeTruthy();
  });

  it("expands vertically via accessibility action and collapses back", async () => {
    const items: NoticeStackItem[] = [
      { id: "a", title: "First notice", dismissLabel: "Dismiss first", onDismiss: jest.fn() },
      { id: "b", title: "Second notice", dismissLabel: "Dismiss second", onDismiss: jest.fn() },
    ];
    const ui = await render(<NoticeStack items={items} />);
    const front = ui.getByText("First notice").parent!.parent!.parent!;
    await fireEvent(front, "accessibilityAction", { nativeEvent: { actionName: "expand" } });

    expect(ui.getByText("2 notices")).toBeTruthy();
    expect(ui.getByText("First notice")).toBeTruthy();
    expect(ui.getByText("Second notice")).toBeTruthy();

    await fireEvent.press(ui.getByLabelText("Collapse notices"));
    expect(ui.queryByText("Second notice")).toBeNull();
  });
});
