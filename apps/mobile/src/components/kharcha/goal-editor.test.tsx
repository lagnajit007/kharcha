import { fireEvent, render } from "@testing-library/react-native";
import { upsertGoal } from "@/db/repo";
import { GoalEditor } from "./goal-editor";

jest.mock("@/db/provider", () => ({ useDb: () => ({ mutate: (write: () => void) => write() }) }));
jest.mock("@/db/repo", () => ({ upsertGoal: jest.fn() }));
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("@/components/ui/icons", () => ({ Search: () => null, X: () => null }));

beforeEach(() => jest.clearAllMocks());

it("saves an item amount as integer paise", async () => {
  const saved = jest.fn();
  const ui = await render(<GoalEditor itemId={7} onSaved={saved} />);
  await fireEvent.changeText(ui.getByLabelText("Monthly limit in rupees"), "1,200.05");
  await fireEvent.press(ui.getByText("Save goal"));
  expect(upsertGoal).toHaveBeenCalledWith(
    undefined,
    expect.objectContaining({ itemId: 7, limitPaise: 120005, limitCount: null }),
  );
  expect(saved).toHaveBeenCalledTimes(1);
});

it("clears the amount on switching units and rejects fractional payment counts", async () => {
  const saved = jest.fn();
  const ui = await render(<GoalEditor categoryId={4} onSaved={saved} />);
  await fireEvent.changeText(ui.getByLabelText("Monthly limit in rupees"), "500");
  await fireEvent.press(ui.getByText("Payment count"));
  const field = ui.getByLabelText("Payments per month");
  expect(field.props.value).toBe("");
  await fireEvent.changeText(field, "1.5");
  await fireEvent.press(ui.getByText("Save goal"));
  expect(upsertGoal).not.toHaveBeenCalled();
  await fireEvent.changeText(field, "3");
  await fireEvent.press(ui.getByText("Save goal"));
  expect(upsertGoal).toHaveBeenCalledWith(
    undefined,
    expect.objectContaining({ categoryId: 4, limitPaise: null, limitCount: 3 }),
  );
  expect(saved).toHaveBeenCalledTimes(1);
});
