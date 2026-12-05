import { summaryAsOf } from "./days";

describe("summary as-of time", () => {
  it("uses the current read time when the displayed clock is stale", () => {
    expect(summaryAsOf(1_000, 2_000)).toBe(2_000);
  });

  it("does not move backward when the display clock is newer", () => {
    expect(summaryAsOf(2_000, 1_000)).toBe(2_000);
  });
});
