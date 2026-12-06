import { fireEvent, render } from "@testing-library/react-native";
import { router } from "expo-router";
import { Screen } from "./screen";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), canGoBack: jest.fn(() => true), navigate: jest.fn() },
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: function MockSafeAreaView({ children }: { children: React.ReactNode }) {
    const RN = jest.requireActual<typeof import("react-native")>("react-native");
    return <RN.View>{children}</RN.View>;
  },
}));

jest.mock("@/components/ui/icons", () => ({
  ChevronLeft: () => null,
  Settings: () => null,
}));

describe("Screen navigation frame (Spec 02)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows back chevron and subtitle on pushed screens (showSettings=false) without a manual Home button", async () => {
    const { getByRole, getByText, queryByRole } = await render(
      <Screen title="Settings" subtitle="Control your data" showSettings={false}>
        <></>
      </Screen>,
    );
    expect(getByText("Settings")).toBeTruthy();
    expect(getByText("Control your data")).toBeTruthy();
    expect(queryByRole("button", { name: "Settings" })).toBeNull();
    await fireEvent.press(getByRole("button", { name: "Go back" }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("shows Settings action and no back chevron on root tab screens", async () => {
    const { getByRole, queryByRole, getByText } = await render(
      <Screen title="Payments" subtitle="Find and fix any payment">
        <></>
      </Screen>,
    );
    expect(getByText("Find and fix any payment")).toBeTruthy();
    expect(queryByRole("button", { name: "Go back" })).toBeNull();
    await fireEvent.press(getByRole("button", { name: "Settings" }));
    expect(router.navigate).toHaveBeenCalledWith("/settings");
  });
});
