import { render } from "@testing-library/react-native";
import Recap from "@/app/recap";

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/components/ui/screen", () => ({ Screen: jest.requireActual("react-native").View }));
jest.mock("@/components/ui/icons", () => ({ Eye: () => null, EyeOff: () => null, Share2: () => null }));
jest.mock("@/components/period/month-period", () => ({ useMonthPeriod: () => ({ monthOffset: 0 }) }));
jest.mock("@/components/kharcha/weekly-spend", () => ({ WeeklySpend: () => null }));
jest.mock("@/components/kharcha/recap-stats", () => ({ RecapStats: () => null }));
jest.mock("@/components/kharcha/receipt-edge", () => ({ ReceiptEdge: () => { throw new Error("Unexpected receipt edge"); } }));
jest.mock("@/lib/files", () => ({}));
jest.mock("@/hooks/use-now", () => ({ useNow: () => 1700000000000 }));
jest.mock("@/db/provider", () => ({ useQuery: () => ({ paymentCount: 1, topItems: [] }) }));

it("rounds both ends of the monthly highlights container", async () => {
  const ui = await render(<Recap />);
  const card = ui.getByText("Top 3 items").parent?.parent;
  expect(card?.props.className).toContain("rounded-card");
});
