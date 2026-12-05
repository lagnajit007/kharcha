import { render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { AppBottomSheetModal } from "./bottom-sheet";

const mockSheetProps = jest.fn();

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  const MockSheet = React.forwardRef((props: Record<string, unknown>, _ref: unknown) => {
    mockSheetProps(props);
    return React.createElement(Native.View, { testID: "bottom-sheet" }, props.children as React.ReactNode);
  });
  MockSheet.displayName = "MockSheet";
  return {
    BottomSheetBackdrop: () => null,
    BottomSheetModal: MockSheet,
  };
});

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("./icons", () => ({ Search: () => null, X: () => null }));

describe("AppBottomSheetModal", () => {
  it("applies the shared backdrop, surface, and handle to every sheet", async () => {
    mockSheetProps.mockClear();
    await render(
      <AppBottomSheetModal snapPoints={["50%"]}>
        <View />
      </AppBottomSheetModal>,
    );

    expect(screen.getByTestId("bottom-sheet")).toBeTruthy();
    expect(mockSheetProps).toHaveBeenCalledWith(
      expect.objectContaining({
        backdropComponent: expect.any(Function),
        backgroundComponent: expect.any(Function),
        handleComponent: expect.any(Function),
      }),
    );
  });
});
