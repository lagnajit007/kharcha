import { fireEvent, render } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import Welcome from "../app/welcome";

const mockMutate = jest.fn((fn: (db: unknown) => unknown) => fn({}));

jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
}));

jest.mock("@/db/provider", () => ({
  useDb: () => ({ mutate: mockMutate }),
}));

jest.mock("@/db/repo", () => ({
  setSetting: jest.fn(),
}));

jest.mock("@/components/kharcha/onboarding-illustration", () => ({
  OnboardingIllustration: () => null,
}));

jest.mock("@/theme/motion", () => ({
  duration: {
    press: 100,
    chip: 160,
    fade: 150,
    toastIn: 220,
    toastOut: 160,
    enter: 300,
    exit: 200,
    sheetOpen: 320,
    sheetClose: 220,
    pagePush: 300,
    pagePop: 250,
    shimmer: 1400,
    sheet: 320,
    skeleton: 1400,
  },
  easing: {
    standard: (t: number) => t,
    emphasizedDecel: (t: number) => t,
    emphasizedAccel: (t: number) => t,
    linear: (t: number) => t,
  },
  spring: {
    sheet: { damping: 24, stiffness: 300, mass: 1 },
    crisp: { damping: 24, stiffness: 320, mass: 0.9 },
    press: { damping: 18, stiffness: 340, mass: 0.85 },
  },
  sheetSpring: { damping: 24, stiffness: 300, mass: 1 },
  useMotion: () => ({
    reduced: false,
    pressScale: 0.98,
    duration: { press: 100, chip: 160, sheet: 320 },
    sheetSpring: { damping: 24, stiffness: 300, mass: 1 },
  }),
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: function MockSafeAreaView({ children }: { children: React.ReactNode }) {
    const RN = jest.requireActual<typeof import("react-native")>("react-native");
    return <RN.View>{children}</RN.View>;
  },
}));

jest.mock("@/components/ui/icons", () => ({
  ChevronLeft: () => null,
}));

describe("Spec 02 onboarding navigation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useLocalSearchParams as jest.Mock).mockReturnValue({});
  });

  it("offers Skip on step 1 and navigates immediately to Home with defaults", async () => {
    const { getByRole, getByText } = await render(<Welcome />);
    expect(getByText("Know what your UPI payments actually bought")).toBeTruthy();
    await fireEvent.press(getByRole("button", { name: "Skip" }));
    expect(mockMutate).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("supports Next and top-left Back chevron between steps 1, 2, and 3", async () => {
    const { getByRole, getByText, queryByRole } = await render(<Welcome />);
    expect(queryByRole("button", { name: "Go back" })).toBeNull();
    await fireEvent.press(getByRole("button", { name: "Next" }));
    expect(getByText("Your data stays on this phone")).toBeTruthy();
    await fireEvent.press(getByRole("button", { name: "Go back" }));
    expect(getByText("Know what your UPI payments actually bought")).toBeTruthy();
  });

  it("keeps restore available from the opening page and the last step", async () => {
    const ui = await render(<Welcome />);
    expect(ui.getByRole("button", { name: "Restore from backup" })).toBeTruthy();
    await fireEvent.press(ui.getByRole("button", { name: "Next" }));
    await fireEvent.press(ui.getByRole("button", { name: "Next" }));
    expect(ui.getByRole("button", { name: "Set PIN" })).toBeTruthy();
    await fireEvent.press(ui.getByRole("button", { name: "Restore from backup" }));
    expect(router.push).toHaveBeenCalledWith("/backup");
  });

  it("returns to previous screen when replayed from Settings and closed/skipped cleanly", async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ replay: "1" });
    const { getByRole } = await render(<Welcome />);
    await fireEvent.press(getByRole("button", { name: "Skip" }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});
