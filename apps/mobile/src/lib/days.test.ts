import { recapWeek, recapDays, recapOffset, summaryAsOf } from "./days";

it("keeps the selected month separate from previous-month notifications", () => {
  const now = Date.parse("2026-01-01T00:00:00+05:30");
  expect(recapOffset(now, "selected", -13)).toBe(-13);
  expect(recapOffset(now, "selected", 0)).toBe(0);
  expect(recapOffset(now, "previous", -13)).toBe(-1);
  expect(recapOffset(now, undefined, 0)).toBe(-1);
});

it("uses inclusive IST days so far and full historical months for daily averages", () => {
  const march = Date.parse("2024-02-29T18:30:00Z");
  expect(recapDays(march, 0)).toBe(1);
  expect(recapDays(march - 1, 0)).toBe(29);
  expect(recapDays(march, -1)).toBe(29);
  expect(recapDays(march, -13)).toBe(28);
});

describe("summary as-of time", () => {
  it("uses the current read time when the displayed clock is stale", () => {
    expect(summaryAsOf(1_000, 2_000)).toBe(2_000);
  });

  it("does not move backward when the display clock is newer", () => {
    expect(summaryAsOf(2_000, 1_000)).toBe(2_000);
  });
});

it("clips the recap week at IST month boundaries and includes leap day", () => {
  const now = Date.parse("2024-02-29T18:30:00Z");
  expect(recapWeek(now,0).dates).toEqual([{key:"2024-03-01", weekday:"Fri",day:1}]);
  expect(recapWeek(now,-1).dates.map(d=>d.day)).toEqual([23,24,25,26,27,28,29]);
  expect(recapWeek(now,-1).to).toBe(now);
  expect(recapWeek(now,0).to).toBe(now+1);
});
