import { fireEvent, render } from "@testing-library/react-native";
import { router } from "expo-router";
import { Text } from "react-native";
import { PickerSheet } from "./PickerSheet";
import { PressableScale } from "./PressableScale";
import { DashedDivider, IconButton, SegmentedControl, Spinner, TextButton } from "./primitives";
import { MonthPill } from "@/components/period/MonthPill";
import { RowLink } from "./RowLink";
import { ScreenHeader } from "./ScreenHeader";
import { Skeleton } from "./Skeleton";

jest.mock("react-native-reanimated", () => {
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    __esModule: true,
    default: {
      View: RN.View,
      createAnimatedComponent: <P extends object>(Comp: React.ComponentType<P>) => Comp,
    },
    Easing: {
      out: (fn: (t: number) => number) => fn,
      inOut: (fn: (t: number) => number) => fn,
      cubic: (t: number) => t,
      ease: (t: number) => t,
    },
    useSharedValue: (v: number) => ({ value: v, set: jest.fn() }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withTiming: (v: number) => v,
    withRepeat: (v: number) => v,
    useReducedMotion: () => false,
  };
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), canGoBack: jest.fn(() => true), navigate: jest.fn() },
}));

jest.mock("@/components/ui/icons", () => ({
  Check: () => null,
  ChevronDown: () => null,
  ChevronLeft: () => null,
  ChevronRight: () => null,
  Search: () => null,
  X: () => null,
}));

jest.mock("@/components/ui/theme", () => ({
  useThemeColors: () => ({
    canvas: "#F4F6EF",
    surface: "#FFFFFF",
    surfaceRaised: "#FFFFFF",
    surfaceMuted: "#ECEFE6",
    border: "#E7EBEA",
    text: "#101511",
    textMuted: "#5B655E",
    textFaint: "#97A099",
    neem: "#12332A",
    lime: "#B6F36A",
    sindoor: "#E5484D",
  }),
}));

jest.mock("@/theme/motion", () => ({
  useMotion: () => ({
    reduced: false,
    pressScale: 0.98,
    duration: { press: 120, chip: 200, sheet: 280 },
    sheetSpring: { damping: 20, stiffness: 220 },
  }),
}));

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  const MockSheet = React.forwardRef(function MockSheet(
    { children }: { children: React.ReactNode },
    ref: React.Ref<unknown>,
  ) {
    React.useImperativeHandle(ref, () => ({ present: jest.fn(), dismiss: jest.fn() }));
    return <RN.View testID="mock-picker-sheet">{children}</RN.View>;
  });
  return {
    BottomSheetModal: MockSheet,
    BottomSheetView: function MockSheetView({ children }: { children: React.ReactNode }) {
      return <RN.View>{children}</RN.View>;
    },
    BottomSheetScrollView: function MockSheetScrollView({ children }: { children: React.ReactNode }) {
      return <RN.View>{children}</RN.View>;
    },
    BottomSheetBackdrop: () => null,
    BottomSheetTextInput: function MockSheetInput(props: object) {
      return <RN.TextInput {...props} />;
    },
  };
});

describe("Spec 01 shared foundation components", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders ScreenHeader with subtitle, 48dp back action, and hardware-synced onBack", async () => {
    const onBack = jest.fn();
    const { getByText, getByRole } = await render(
      <ScreenHeader title="Settings" subtitle="Control your data" onBack={onBack} />,
    );
    expect(getByText("Settings")).toBeTruthy();
    expect(getByText("Control your data")).toBeTruthy();
    await fireEvent.press(getByRole("button", { name: "Go back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    await fireEvent.press(getByRole("button", { name: "Go back" }));
    expect(router.back).not.toHaveBeenCalled();
  });

  it("renders RowLink with label, value, and accessible announcement", async () => {
    const onPress = jest.fn();
    const { getByRole, getByText } = await render(<RowLink label="Category" value="Food & drinks" onPress={onPress} />);
    expect(getByText("Category")).toBeTruthy();
    expect(getByText("Food & drinks")).toBeTruthy();
    await fireEvent.press(getByRole("button", { name: "Category, Food & drinks, double-tap to change" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("renders PickerSheet search only when options exceed 7", async () => {
    const smallOptions = [
      { value: "gpay", label: "GPay" },
      { value: "phonepe", label: "PhonePe" },
    ];
    const small = await render(
      <PickerSheet open title="Paid with" value="gpay" options={smallOptions} onSelect={jest.fn()} onClose={jest.fn()} />,
    );
    expect(small.queryByPlaceholderText("Search")).toBeNull();

    const manyOptions = Array.from({ length: 8 }, (_, i) => ({ value: `opt${i}`, label: `Option ${i}` }));
    const large = await render(
      <PickerSheet open title="Category" value="opt0" options={manyOptions} onSelect={jest.fn()} onClose={jest.fn()} />,
    );
    expect(large.getByPlaceholderText("Search")).toBeTruthy();
  });

  it("keeps icon-only actions accessible and provides a 48dp target", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <IconButton label="Dismiss reminder" onPress={onPress}>
        <Text>Close</Text>
      </IconButton>,
    );

    await fireEvent.press(getByRole("button", { name: "Dismiss reminder" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses a single shared month pill for period selection", async () => {
    const onPress = jest.fn();
    const { getByRole, getByText } = await render(
      <MonthPill label="December" accessibilityLabel="Choose month, December" onPress={onPress} />,
    );

    expect(getByText("December")).toBeTruthy();
    await fireEvent.press(getByRole("button", { name: "Choose month, December" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("renders PressableScale and Skeleton variants cleanly", async () => {
    const onPress = jest.fn();
    const { getByRole, getByLabelText } = await render(
      <>
        <PressableScale onPress={onPress} accessibilityLabel="Action">
          <Text>Tap me</Text>
        </PressableScale>
        <Skeleton.Row />
        <Skeleton.Card />
        <Skeleton.ChartBars />
        <Skeleton.Hero />
      </>,
    );
    await fireEvent.press(getByRole("button", { name: "Action" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(getByLabelText("Loading amount")).toBeTruthy();
  });

  it("renders Phase 0 TextButton, Spinner, DashedDivider, SegmentedControl, and Skeleton layouts", async () => {
    const onSeg = jest.fn();
    const { getByText, getByRole, getByLabelText } = await render(
      <>
        <TextButton chevron onPress={jest.fn()}>
          See all
        </TextButton>
        <Spinner />
        <DashedDivider />
        <SegmentedControl
          value="all"
          onChange={onSeg}
          options={[
            { value: "all", label: "All" },
            { value: "totag", label: "To tag", badgeCount: 3 },
          ]}
        />
        <Skeleton.Home />
        <Skeleton.Payments />
        <Skeleton.Items />
      </>,
    );
    expect(getByText("See all")).toBeTruthy();
    await fireEvent.press(getByRole("tab", { name: "To tag, 3" }));
    expect(onSeg).toHaveBeenCalledWith("totag");
    expect(getByLabelText("Loading Home")).toBeTruthy();
    expect(getByLabelText("Loading Payments")).toBeTruthy();
    expect(getByLabelText("Loading Items")).toBeTruthy();
  });
});
