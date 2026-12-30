import { act, render, screen } from "@testing-library/react-native";
import { BackHandler, View } from "react-native";
import { AppBottomSheetModal } from "./bottom-sheet";

const mockSheetProps = jest.fn();
const mockDismiss = jest.fn();

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  const MockSheet = React.forwardRef((props: Record<string, unknown>, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({
      present: jest.fn(),
      dismiss: mockDismiss,
    }));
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
        style: expect.arrayContaining([
          expect.objectContaining({
            overflow: "hidden",
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
          }),
        ]),
      }),
    );
  });

  it("dismisses an open sheet on Android hardware back without exiting the screen", async () => {
    mockSheetProps.mockClear();
    mockDismiss.mockClear();
    const listeners: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    const addSpy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_ev, cb) => {
      listeners.push(cb);
      return {
        remove: () => {
          const idx = listeners.indexOf(cb);
          if (idx >= 0) listeners.splice(idx, 1);
        },
      };
    });

    const onChange = jest.fn();
    await render(
      <AppBottomSheetModal snapPoints={["50%"]} onChange={onChange}>
        <View />
      </AppBottomSheetModal>,
    );

    const lastCall = mockSheetProps.mock.calls.at(-1)?.[0] as {
      onChange?: (index: number, position: number, type: number) => void;
    };

    // Closed by default: no back handler registered.
    expect(listeners).toHaveLength(0);

    // Opening registers back handler; pressing back dismisses the sheet and consumes the event.
    await act(async () => {
      lastCall.onChange?.(0, 0, 0);
    });
    expect(onChange).toHaveBeenCalledWith(0, 0, 0);
    expect(listeners).toHaveLength(1);
    expect(listeners[0]!({} as never)).toBe(true);
    expect(mockDismiss).toHaveBeenCalledTimes(1);

    // Closing removes the back handler.
    await act(async () => {
      lastCall.onChange?.(-1, 0, 0);
    });
    expect(listeners).toHaveLength(0);
    addSpy.mockRestore();
  });
});
