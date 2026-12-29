import { groupOwedByPerson } from "./owed-grouping";
import type { PaymentRow } from "@/db/repo";

const makeRow = (id: number, amountPaise: number, paidForName: string | null, shopName: string | null): PaymentRow =>
  ({
    id,
    amountPaise,
    paidForName,
    shopName,
    direction: "debit",
    kind: "paid_for_other",
    status: "tagged",
    source: "manual",
    occurredAt: 1_766_000_000_000,
    settledAt: null,
    lines: [],
  }) as unknown as PaymentRow;

describe("groupOwedByPerson", () => {
  it("groups case-insensitively by person and sorts highest total first", () => {
    const groups = groupOwedByPerson([
      makeRow(1, 45000, "Ananya", "Zepto"),
      makeRow(2, 120000, "Rohan", "Rent"),
      makeRow(3, 18000, "ananya", "Cafe"),
    ]);
    expect(groups.map((g) => [g.person, g.totalPaise, g.rows.length])).toEqual([
      ["Rohan", 120000, 1],
      ["Ananya", 63000, 2],
    ]);
  });
});
