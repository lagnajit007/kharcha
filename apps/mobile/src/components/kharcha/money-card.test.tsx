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
    expect(screen.getByRole("button").props.accessibilityLabel).toBe(
      "Spent in November: ₹1,500. ₹500 more than October · 50%. Open payments for this period",
    );
    expect(JSON.stringify(screen.toJSON())).not.toContain('"accessibilityRole":"progressbar"');
  });

  it("labels the current month as spending so far", async () => {
    const screen = await render(
      <MoneyCard
        monthLabel="December"
        lastMonthLabel="November"
        thisMonthPaise={100_000}
        lastMonthPaise={80_000}
        currentMonth
      />,
    );

    expect(screen.getByText("Spent in December so far")).toBeTruthy();
    expect(screen.getByLabelText(/Spent in December so far:/)).toBeTruthy();
  });
});
