import { render, fireEvent } from "@testing-library/react-native";
import { DeleteDataSheet } from "./delete-data-sheet";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  const MockSheet = React.forwardRef((props: { children?: React.ReactNode }, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({ present: jest.fn(), dismiss: jest.fn() }));
    return <RN.View>{props.children}</RN.View>;
  });
  MockSheet.displayName = "MockSheet";
  return {
    BottomSheetBackdrop: () => null,
    BottomSheetModal: MockSheet,
    BottomSheetScrollView: RN.ScrollView,
  };
});
jest.mock("@/components/ui/icons", () => ({ Trash2: () => null }));

it("allows cancellation and requires explicit confirmation exactly once", async () => {
  const onCancel = jest.fn();
  const onConfirm = jest.fn();
  const ui = await render(<DeleteDataSheet onCancel={onCancel} onConfirm={onConfirm} />);
  await fireEvent.press(ui.getByText("Cancel"));
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onConfirm).not.toHaveBeenCalled();
  const confirm = ui.getByText("Delete everything");
  await fireEvent.press(confirm);
  await fireEvent.press(confirm);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});
