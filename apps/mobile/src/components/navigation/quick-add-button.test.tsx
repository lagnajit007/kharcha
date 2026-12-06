import { fireEvent, render } from "@testing-library/react-native";
import { QuickAddButton } from "./quick-add-button";

jest.mock("@/components/ui/icons", () => ({ Plus: () => null }));

describe("quick add button", () => {
  it("shows a high-contrast label on its lime surface", async () => {
    const { getByText, getByRole } = await render(<QuickAddButton compact={false} bottomOffset={80} onPress={jest.fn()} />);
    const label = getByText("Add payment");
    expect(getByRole("button", { name: "Add payment" })).toBeTruthy();
    expect(label.props.className).toContain("text-on-lime");
  });

  it("keeps its accessible name when compacted to the icon", async () => {
    const onPress = jest.fn();
    const { queryByText, getByRole } = await render(<QuickAddButton compact bottomOffset={80} onPress={onPress} />);
    expect(queryByText("Add payment")).toBeNull();
    await fireEvent.press(getByRole("button", { name: "Add payment" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
