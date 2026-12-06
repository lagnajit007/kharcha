import { fillLastWithRemainder, sanitizeDecimalInput, splitEvenly, splitStatus } from "./split";

describe("Spec 04 item split helpers", () => {
  it("distributes paise remainder deterministically from the first line", () => {
    expect(splitEvenly(10_000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEvenly(10_000, 2)).toEqual([5000, 5000]);
  });

  it("rejects letters in item split inputs", () => {
    expect(sanitizeDecimalInput("abc12.34xyz")).toBe("12.34");
    expect(sanitizeDecimalInput("45.6789")).toBe("45.67");
    expect(sanitizeDecimalInput("1.2.3")).toBe("1.23");
  });

  it("computes remaining amount and fills the last line cleanly", () => {
    expect(splitStatus(10_000, [4_000, 6_000])).toEqual({ state: "ok", diff: 0 });
    expect(splitStatus(10_000, [4_000, 5_000])).toEqual({ state: "left", diff: 1_000 });
    expect(splitStatus(10_000, [6_000, 5_000])).toEqual({ state: "over", diff: 1_000 });

    expect(fillLastWithRemainder(10_000, [3_500, 0])).toEqual([3_500, 6_500]);
    expect(fillLastWithRemainder(10_000, [3_500, 2_500, 900])).toEqual([3_500, 2_500, 4_000]);
  });
});
