import { render } from "@testing-library/react-native";
import { MoneyCard } from "./money-card";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/components/ui/icons", () => ({ Search: () => null, X: () => null }));

describe("MoneyCard", () => {
  it("presents a plain comparison line without a ratio or progress bar", async () => {
    const screen = await render(
      <MoneyCard
        monthLabel="November"
        lastMonthLabel="October"
        thisMonthPaise={150_000}
        lastMonthPaise={100_000}
        onPress={() => {}}
      />,
    );

    expect(screen.getByText("Spent in November")).toBeTruthy();
    expect(screen.getByText("₹500 more than October · 50%")).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toContain('"accessibilityRole":"progressbar"');
  });
});
