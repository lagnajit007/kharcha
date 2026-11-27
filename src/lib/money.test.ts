import { describe, expect, it } from "vitest";
import { formatINR } from "./money";

describe("formatINR", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR(140000_00)).toBe("₹1,40,000");
    expect(formatINR(1_00_00_000_00)).toBe("₹1,00,00,000");
    expect(formatINR(999_00)).toBe("₹999");
  });

  it("shows paise only when there are any", () => {
    expect(formatINR(2000)).toBe("₹20");
    expect(formatINR(2050)).toBe("₹20.50");
    expect(formatINR(50)).toBe("₹0.50");
    expect(formatINR(0)).toBe("₹0");
  });

  it("refuses non-integer paise", () => {
    expect(() => formatINR(10.5)).toThrow();
  });
});
