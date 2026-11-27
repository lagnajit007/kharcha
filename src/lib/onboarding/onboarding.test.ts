import { describe, expect, it } from "vitest";
import {
  STARTER_ITEMS,
  UPI_APPS,
  onboardingSchema,
  planOnboarding,
  type ExistingItem,
} from "./onboarding";

const categories = [
  "Food & drinks",
  "Groceries",
  "Transport",
  "Habits",
  "Bills & recharge",
  "Health",
  "Shopping",
  "Entertainment",
  "Housing",
  "Other",
].map((name, i) => ({ id: `cat-${i}`, name }));
const catId = (name: string) => categories.find((c) => c.name === name)!.id;

describe("starter data", () => {
  it("offers the six UPI apps from the PRD", () => {
    expect(UPI_APPS.map((a) => a.value)).toEqual([
      "gpay",
      "phonepe",
      "navi",
      "bhim",
      "paytm",
      "other",
    ]);
  });

  it("has at least 20 starter items, each in a default category, with unique names", () => {
    expect(STARTER_ITEMS.length).toBeGreaterThanOrEqual(20);
    const names = STARTER_ITEMS.map((i) => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const item of STARTER_ITEMS) {
      expect(
        categories.map((c) => c.name),
        item.name,
      ).toContain(item.category);
    }
    for (const must of ["Milk", "Chai", "Cigarettes", "Metro", "Groceries"]) {
      expect(STARTER_ITEMS.map((i) => i.name)).toContain(must);
    }
  });
});

describe("onboardingSchema", () => {
  it("requires at least one UPI app and one item", () => {
    expect(onboardingSchema.safeParse({ upiApps: [], items: ["Milk"] }).success).toBe(false);
    expect(onboardingSchema.safeParse({ upiApps: ["gpay"], items: [] }).success).toBe(false);
    expect(onboardingSchema.safeParse({ upiApps: ["gpay"], items: ["  "] }).success).toBe(false);
  });

  it("rejects unknown UPI apps", () => {
    expect(onboardingSchema.safeParse({ upiApps: ["venmo"], items: ["Milk"] }).success).toBe(false);
  });

  it("trims, collapses spaces and de-duplicates items case-insensitively", () => {
    const r = onboardingSchema.parse({
      upiApps: ["gpay", "gpay", "bhim"],
      items: ["Milk", " milk ", "Pan   masala", "", "Chai"],
    });
    expect(r.upiApps).toEqual(["gpay", "bhim"]);
    expect(r.items).toEqual(["Milk", "Pan masala", "Chai"]);
  });

  it("rejects names over 60 characters and more than 60 items", () => {
    expect(onboardingSchema.safeParse({ upiApps: ["gpay"], items: ["x".repeat(61)] }).success).toBe(
      false,
    );
    const many = Array.from({ length: 61 }, (_, i) => `Item ${i}`);
    expect(onboardingSchema.safeParse({ upiApps: ["gpay"], items: many }).success).toBe(false);
  });
});

describe("planOnboarding", () => {
  it("creates new items in their starter category, custom ones under Other", () => {
    const plan = planOnboarding({
      userId: "u1",
      categories,
      existing: [],
      input: { upiApps: ["gpay"], items: ["Milk", "Metro", "Pan masala"] },
    });
    expect(plan.insert).toEqual([
      { user_id: "u1", name: "Milk", category_id: catId("Groceries"), is_usual: true },
      { user_id: "u1", name: "Metro", category_id: catId("Transport"), is_usual: true },
      { user_id: "u1", name: "Pan masala", category_id: catId("Other"), is_usual: true },
    ]);
    expect(plan.markUsual).toEqual([]);
    expect(plan.profile).toEqual({ upi_apps: ["gpay"] });
  });

  it("is idempotent: re-running marks existing items usual instead of duplicating", () => {
    const existing: ExistingItem[] = [
      { id: "i1", name: "milk", is_usual: false },
      { id: "i2", name: "Chai", is_usual: true },
    ];
    const plan = planOnboarding({
      userId: "u1",
      categories,
      existing,
      input: { upiApps: ["bhim"], items: ["Milk", "Chai", "Fuel"] },
    });
    expect(plan.insert.map((i) => i.name)).toEqual(["Fuel"]);
    expect(plan.markUsual).toEqual(["i1"]);
    expect(plan.unmarkUsual).toEqual([]);
  });

  it("unmarks usual items the user deselected, keeping the items and their history", () => {
    const existing: ExistingItem[] = [
      { id: "i1", name: "Milk", is_usual: true },
      { id: "i2", name: "Chai", is_usual: true },
      { id: "i3", name: "Bus", is_usual: false },
    ];
    const plan = planOnboarding({
      userId: "u1",
      categories,
      existing,
      input: { upiApps: ["gpay"], items: ["chai"] },
    });
    expect(plan.unmarkUsual).toEqual(["i1"]);
    expect(plan.markUsual).toEqual([]);
    expect(plan.insert).toEqual([]);
  });

  it("leaves category empty if the user's categories are missing", () => {
    const plan = planOnboarding({
      userId: "u1",
      categories: [],
      existing: [],
      input: { upiApps: ["gpay"], items: ["Milk"] },
    });
    expect(plan.insert[0].category_id).toBeNull();
  });
});
