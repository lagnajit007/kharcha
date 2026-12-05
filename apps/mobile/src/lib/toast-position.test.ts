import { toastBottomOffset } from "./toast-position";

describe("toast bottom offset", () => {
  it("places tab success feedback above the floating add button", () => {
    expect(toastBottomOffset(true, 6)).toBe(150);
    expect(toastBottomOffset(true, 34)).toBe(178);
  });

  it("keeps non-tab feedback above the system inset", () => {
    expect(toastBottomOffset(false, 20)).toBe(32);
  });
});
