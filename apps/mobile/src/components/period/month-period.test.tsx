import { fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { MonthPeriodProvider, useMonthPeriod } from "./month-period";

const mockPresent = jest.fn();
const mockDismiss = jest.fn();

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  const MockSheet = React.forwardRef((props: Record<string, unknown>, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({
      present: mockPresent,
      dismiss: mockDismiss,
    }));
    return React.createElement(Native.View, { testID: "month-sheet" }, props.children as React.ReactNode);
  });
  MockSheet.displayName = "MockSheet";
  return {
    BottomSheetBackdrop: () => null,
    BottomSheetModal: MockSheet,
    BottomSheetScrollView: (props: Record<string, unknown>) =>
      React.createElement(Native.ScrollView, props, props.children as React.ReactNode),
  };
});

jest.mock("@/components/ui/icons", () => ({
  ChevronLeft: () => null,
  ChevronRight: () => null,
}));

jest.mock("@/hooks/use-now", () => ({
  useNow: () => Date.UTC(2026, 11, 6, 10, 0, 0),
}));

jest.mock("@/db/provider", () => ({
  useDb: () => ({ db: {} }),
  useQuery: () => Date.UTC(2026, 9, 5, 10, 0, 0),
}));

jest.mock("@/db/repo", () => ({
  earliestPaymentAt: jest.fn(),
  paymentMonthOffsets: () => [0, -1, -2],
}));

function Harness() {
  const { monthOffset, earliestOffset, openMonthPicker } = useMonthPeriod();
  return (
    <>
      <Text testID="offset">{`${monthOffset}:${earliestOffset}`}</Text>
      <Pressable onPress={openMonthPicker}>
        <Text>Open picker</Text>
      </Pressable>
    </>
  );
}

describe("MonthPeriodProvider", () => {
  it("presents the month sheet directly, updates offset on selection, and resets on This month", async () => {
    mockPresent.mockClear();
    mockDismiss.mockClear();

    await render(
      <MonthPeriodProvider>
        <Harness />
      </MonthPeriodProvider>,
    );

    expect(screen.getByTestId("offset").props.children).toBe("0:-2");

    await fireEvent.press(screen.getByText("Open picker"));
    expect(mockPresent).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText("November"));
    expect(screen.getByTestId("offset").props.children).toBe("-1:-2");
    expect(mockDismiss).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText("This month"));
    expect(screen.getByTestId("offset").props.children).toBe("0:-2");
    expect(mockDismiss).toHaveBeenCalledTimes(2);
  });
});
