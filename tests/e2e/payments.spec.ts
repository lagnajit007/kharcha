import { expect, test, type Page } from "@playwright/test";
import { requireSignedIn } from "./signed-in";

requireSignedIn();

/** Unique per test run so parallel tests on the shared e2e account don't see each other. */
const unique = (label: string) =>
  `${label} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

async function quickAdd(page: Page, amount: string, shop: string, items: string[]) {
  await page.goto("/add");
  const sheet = page.getByRole("dialog", { name: "Quick add" });
  await sheet.getByRole("spinbutton", { name: "Amount" }).fill(amount);
  await sheet.getByLabel("Paid to").fill(shop);
  for (const item of items) {
    await sheet.getByLabel("Something else?").fill(item);
    await sheet.getByRole("button", { name: "Add", exact: true }).click();
  }
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(new RegExp(`Saved .* at ${shop}`))).toBeVisible();
}

async function findPayment(page: Page, shop: string) {
  await page.goto("/transactions");
  await page.getByLabel("Search").fill(shop);
  await expect(page.getByTestId("results-summary")).toContainText("1 payment");
  return page.getByTestId("payment-row").filter({ hasText: shop });
}

test("add a payment, find it by search, and edit its items", async ({ page }) => {
  const shop = unique("Edit Store");
  await quickAdd(page, "60", shop, ["Milk"]);

  const row = await findPayment(page, shop);
  await row.click();
  const drawer = page.getByRole("dialog", { name: shop });
  await expect(drawer.getByTestId("drawer-amount")).toHaveText("₹60");
  await expect(drawer.getByText("Milk")).toBeVisible();

  await drawer.getByRole("button", { name: "Edit" }).click();
  const sheet = page.getByRole("dialog", { name: "Edit payment" });
  await sheet.getByLabel("Something else?").fill("Bread");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sheet.locator("#split-status")).toHaveText("Adds up to the total");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(`Updated ₹60 at ${shop}`)).toBeVisible();

  // Wait for the refreshed list before reopening.
  await expect(row).toContainText("Bread");
  await row.click();
  await expect(page.getByRole("dialog", { name: shop }).getByText("Bread")).toBeVisible();
  await expect(page.getByRole("dialog", { name: shop }).getByText("₹30").first()).toBeVisible();
});

test("marking a transfer leaves it out of spending", async ({ page }) => {
  const shop = unique("Friend");
  await quickAdd(page, "500", shop, []);

  const row = await findPayment(page, shop);
  await expect(page.getByTestId("results-summary")).toHaveText("1 payment · ₹500 spent");
  await row.click();
  await page.getByRole("switch", { name: "Mark as transfer" }).click();
  await expect(page.getByText(/Marked as a transfer/)).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(page.getByTestId("results-summary")).toHaveText("1 payment · ₹0 spent");
  await expect(row.getByText("Transfer")).toBeVisible();
});

test("delete asks first, then removes the payment", async ({ page }) => {
  const shop = unique("Delete Me");
  await quickAdd(page, "25", shop, ["Chai"]);

  const row = await findPayment(page, shop);
  await row.click();
  await page.getByRole("dialog", { name: shop }).getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this payment?" });
  await confirm.getByRole("button", { name: "Keep it" }).click();
  await expect(confirm).toBeHidden();

  await page.getByRole("dialog", { name: shop }).getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: "Delete this payment?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText(`Deleted ₹25 at ${shop}`)).toBeVisible();
  await expect(page.getByText("No matching payments")).toBeVisible();
});

test("search filters update the URL so lists can be shared and linked", async ({ page }) => {
  await page.goto("/transactions?q=zzz-nothing");
  await expect(page.getByLabel("Search")).toHaveValue("zzz-nothing");
  await expect(page.getByText("No matching payments")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).first().click();
  await expect(page).toHaveURL(/\/transactions$/);

  // Typing filters in the browser: the URL follows, but no server round trip per keystroke.
  let serverRenders = 0;
  page.on("request", (r) => {
    if (r.headers()["rsc"] || r.url().includes("_rsc=")) serverRenders++;
  });
  await page.getByLabel("Search").pressSequentially("umbika", { delay: 30 });
  await expect(page).toHaveURL(/\/transactions\?q=umbika$/);
  expect(serverRenders).toBe(0);
});

test.describe("sample data", () => {
  test.describe.configure({ mode: "serial" });

  test("load a sample month, explore every screen, then remove it", async ({ page }) => {
    await page.goto("/settings");
    const card = page.locator("#sample-data");
    // Clean slate if a previous run was interrupted.
    if (await card.getByRole("button", { name: "Remove sample data" }).isVisible()) {
      await card.getByRole("button", { name: "Remove sample data" }).click();
      await expect(card.getByRole("button", { name: "Load sample data" })).toBeVisible();
    }
    await card.getByRole("button", { name: "Load sample data" }).click();
    await expect(card.getByText(/Added \d+ sample payments/)).toBeVisible({ timeout: 15000 });

    await page.goto("/");
    await expect(page.getByTestId("sample-banner")).toBeVisible();
    await expect(page.getByRole("region", { name: /^Spent in / })).toBeVisible();
    await expect(page.getByRole("list", { name: "Spend by category" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Top items" })).toContainText("Milk");

    await page.goto("/insights?tab=shops");
    await expect(page.getByRole("list", { name: "Spend by shop" })).toContainText(
      "Sharma General Store",
    );

    await page.goto("/inbox");
    await expect(page.getByRole("region", { name: /Needs items/ })).toContainText("Ganesh Medical");
    await expect(page.getByRole("region", { name: /Possible duplicates/ })).toContainText(
      "Annapurna Canteen",
    );
    await expect(
      page.getByRole("navigation", { name: "Main" }).getByText("to review"),
    ).toBeAttached();

    await page.goto("/settings");
    await card.getByRole("button", { name: "Remove sample data" }).click();
    await expect(card.getByText(/Removed \d+ sample payments/)).toBeVisible({ timeout: 15000 });
    await page.goto("/");
    await expect(page.getByTestId("sample-banner")).toHaveCount(0);
  });
});
