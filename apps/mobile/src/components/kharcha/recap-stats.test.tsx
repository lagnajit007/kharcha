import { render } from "@testing-library/react-native";
import { HideAmountsProvider } from "@/components/ui/hide-amounts";
import { ItemStats, RecapStats } from "./recap-stats";

jest.mock("@/components/ui/icons", () => ({
  Calendar: () => null,
  ChartColumn: () => null,
  ReceiptText: () => null,
  Wallet: () => null,
}));

const now = Date.parse("2024-03-01T00:00:00+05:30");
const spending = { thisMonthPaise: 2901, refundPaise: 0, refundsExceedSpend: false };
const data = { monthOffset: -1, totalPaise: 2901, prevTotalPaise: 3300, paymentCount: 2, taggedCount: 1 };

it("rounds to paise and includes days without payments", async () => {
  const ui = await render(<RecapStats spending={spending} data={data} now={now} />);
  expect(ui.getByText("₹14.51")).toBeTruthy();
  expect(ui.getByText("₹1")).toBeTruthy();
  expect(ui.getByText(/₹3.99 less than January/)).toBeTruthy();
});

it("masks both averages and removes the comparison from accessibility", async () => {
  const ui = await render(
    <HideAmountsProvider value={{ hidden: true, toggle: jest.fn() }}>
      <RecapStats spending={{ ...spending, refundPaise: 50, thisMonthPaise: 2851 }} data={data} now={now} />
    </HideAmountsProvider>,
  );
  expect(ui.getAllByLabelText("Amount hidden")).toHaveLength(3);
  expect(ui.getByLabelText("amount hidden")).toBeTruthy();
  expect(ui.queryByText(/₹[0-9]|January|After ₹/)).toBeNull();
  expect(ui.queryByLabelText(/₹|rupees/i)).toBeNull();
});

it("does not report savings or an average payment for an empty month", async () => {
  const ui = await render(
    <RecapStats
      spending={{ ...spending, thisMonthPaise: 0 }}
      data={{ ...data, totalPaise: 0, paymentCount: 0, taggedCount: 0 }}
      now={now}
    />,
  );
  expect(ui.getByText("—")).toBeTruthy();
  expect(ui.queryByText(/less than/)).toBeNull();
});

it("shows the per-unit price and compares against the month before the selection", async () => {
  const current = { totalPaise: 9000, count: 2, qty: 3, avgPaise: 3000 };
  const detail = {
    thisMonth: current,
    sixMonths: [
      { offset: -1, totalPaise: 5000, count: 1, qty: 1 },
      { offset: 0, ...current },
    ],
  };
  const ui = await render(<ItemStats detail={detail} now={now} monthOffset={-1} />);
  expect(ui.getByText("₹30")).toBeTruthy();
  expect(ui.getByText("3 bought")).toBeTruthy();
  expect(ui.getByText(/₹40 more than January/)).toBeTruthy();
});

it("shows net daily spend and refund context for the selected leap month", async () => {
  const ui = await render(
    <RecapStats spending={{ ...spending, thisMonthPaise: 1450, refundPaise: 1451 }} data={data} now={now} />,
  );
  expect(ui.getByText("After ₹14.51 in refunds")).toBeTruthy();
  expect(ui.getByText("29 of 29 days")).toBeTruthy();
  expect(ui.getByText("₹0.50")).toBeTruthy();
});
