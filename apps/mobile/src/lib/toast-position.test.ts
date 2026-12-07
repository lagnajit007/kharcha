import { toastBottomOffset } from "./toast-position";

describe("toast bottom offset", () => {
  it("places tab feedback above the docked bottom navigation bar", () => {
    expect(toastBottomOffset(true, 6)).toBe(86);
    expect(toastBottomOffset(true, 34)).toBe(114);
  });

  it("keeps non-tab feedback above the system inset", () => {
    expect(toastBottomOffset(false, 20)).toBe(32);
  });
});
