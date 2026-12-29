import { render, fireEvent } from "@testing-library/react-native";
import { DeleteDataSheet } from "./delete-data-sheet";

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
