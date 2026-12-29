import { paymentHint } from "./payment-hint";
import { formStatus } from "./payment-form";

it("distinguishes missing and invalid values from ready payments", () => {
  expect(paymentHint("", null, "", null)).toMatch(/Enter/);
  expect(paymentHint("1.001", null, "Shop", null)).toMatch(/decimal/);
  expect(paymentHint("1", 100, "  ", null)).toMatch(/shop/);
  expect(paymentHint("1", 100, "Shop", null)).toBeUndefined();
});

it("keeps exact paise and includes the receipt discount in split guidance", () => {
  const hint = (b: string) => paymentHint("10", 1000, "Shop", formStatus("10", ["a", "b"], { a: "5", b }, 100));
  expect(hint("5.99")).toBe("\u20b90.01 left to assign");
  expect(hint("6.01")).toBe("\u20b90.01 over the total");
  expect(hint("6")).toBeUndefined();
});
