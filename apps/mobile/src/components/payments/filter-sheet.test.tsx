import { createRef } from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { EMPTY_STAGED_FILTERS, FilterSheet, type StagedFilters } from "./filter-sheet";

const mockDismiss = jest.fn();

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    BottomSheetScrollView: (props: Record<string, unknown>) =>
      React.createElement(Native.ScrollView, props, props.children as React.ReactNode),
    BottomSheetTextInput: (props: Record<string, unknown>) =>
      React.createElement(Native.TextInput, props),
  };
});

jest.mock("@/components/ui/bottom-sheet", () => {
  const React = jest.requireActual("react");
  const Native = jest.requireActual("react-native");
  return {
    AppBottomSheetModal: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Native.View, null, children),
  };
});

jest.mock("@/components/ui/icons", () => ({
  Search: () => null,
  X: () => null,
}));

jest.mock("@/hooks/use-now", () => ({
  useNow: () => Date.parse("2026-12-07T10:00:00+05:30"),
}));

jest.mock("@/components/period/month-period", () => ({
  useMonthPeriod: () => ({ monthOffset: 0 }),
}));

jest.mock("@/db/provider", () => ({
  useQuery: (fn: (db: unknown) => unknown) => {
    const code = fn.toString();
    if (code.includes("countPayments")) return 5;
    if (code.includes("listCategories")) return [{ id: 1, name: "Food & Drinks" }];
    if (code.includes("listShops")) return [{ id: 2, displayName: "Chai Point" }];
    return [];
  },
}));

describe("FilterSheet consolidated sections", () => {
  beforeEach(() => {
    mockDismiss.mockReset();
  });

  it("includes section-wise Status and ₹500+ quick filter, and Reset clears all staged filters", async () => {
    const sheetRef = createRef<BottomSheetModal>() as React.MutableRefObject<BottomSheetModal | null>;
    sheetRef.current = { dismiss: mockDismiss } as unknown as BottomSheetModal;

    const applied: StagedFilters = {
      ...EMPTY_STAGED_FILTERS,
      status: "untagged",
      direction: "debit",
      categoryIds: [1],
      minRupees: "50",
    };
    const onApply = jest.fn();

    const ui = await render(
      <FilterSheet sheetRef={sheetRef} applied={applied} query="" onApply={onApply} />,
    );

    expect(ui.getByText("Status")).toBeTruthy();
    expect(ui.getByText("To tag")).toBeTruthy();
    expect(ui.getByText("Tagged")).toBeTruthy();
    expect(ui.getByText("₹500+")).toBeTruthy();

    await fireEvent.press(ui.getByRole("button", { name: "Reset" }));
    await fireEvent.press(ui.getByRole("button", { name: /Show 5 payments/ }));

    expect(onApply).toHaveBeenCalledWith(EMPTY_STAGED_FILTERS);
    expect(mockDismiss).toHaveBeenCalledTimes(1);
  });
});
