import { activeAdvancedCount, EMPTY_STAGED_FILTERS, toPaymentFilters } from "./filter-sheet";
import { monthRange } from "@/lib/days";

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock("@/components/ui/icons", () => ({ Search: () => null, X: () => null }));
jest.mock("@gorhom/bottom-sheet", () => ({
  BottomSheetBackdrop: () => null,
  BottomSheetModal: () => null,
  BottomSheetScrollView: () => null,
  BottomSheetTextInput: () => null,
}));
jest.mock("@/db/provider", () => ({ useQuery: jest.fn() }));
jest.mock("@/db/repo", () => ({ countPayments: jest.fn(), listCategories: jest.fn(), listShops: jest.fn() }));

describe("Payments global month filter", () => {
  const now = Date.parse("2026-12-05T12:00:00+05:30");

  it("uses the shared month by default", () => {
    const range = monthRange(now, -2);
    expect(toPaymentFilters(EMPTY_STAGED_FILTERS, "", now, -2)).toMatchObject({ from: range.from, to: range.to });
    expect(activeAdvancedCount(EMPTY_STAGED_FILTERS)).toBe(0);
  });

  it("marks a preset override as custom and applies its date range", () => {
    const filters = toPaymentFilters(
      { ...EMPTY_STAGED_FILTERS, useGlobalMonth: false, datePreset: "last_7d" },
      "",
      now,
      -2,
    );
    expect(filters.from).not.toBe(monthRange(now, -2).from);
    expect(activeAdvancedCount({ ...EMPTY_STAGED_FILTERS, useGlobalMonth: false, datePreset: "all" })).toBe(1);
  });
});
