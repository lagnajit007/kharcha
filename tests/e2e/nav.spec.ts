import { expect, test } from "@playwright/test";
import { requireSignedIn } from "./signed-in";

requireSignedIn();

const tabs = [
  { label: "Payments", path: "/transactions", heading: "Payments" },
  { label: "Inbox", path: "/inbox", heading: "Inbox" },
  { label: "Insights", path: "/insights", heading: "Insights" },
  { label: "Home", path: "/", heading: "Home" },
];

test("each tab navigates and marks itself as the current page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });

  for (const { label, path, heading } of tabs) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/$" : path}`));
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    // Exactly one tab is current.
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  }
});

test("the raised + button opens Add", async ({ page }) => {
  await page.goto("/");
  // Scoped to the nav: an empty Home has its own "Add a payment" link.
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Add a payment" })
    .click();
  await expect(page).toHaveURL(/\/add$/);
  // Quick add opens straight away on /add.
  await expect(page.getByRole("dialog", { name: "Quick add" })).toBeVisible();
  // No regular tab is marked current on /add.
  await expect(
    page.getByRole("navigation", { name: "Main" }).locator('[aria-current="page"]'),
  ).toHaveCount(0);
});

test("tap targets are at least 44px tall", async ({ page }) => {
  await page.goto("/");
  const links = page.getByRole("navigation", { name: "Main" }).getByRole("link");
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test("the nav does not cover the last item on a long page", async ({ page }) => {
  await page.goto("/transactions");
  await page.locator("main").evaluate((main) => {
    for (let i = 1; i <= 60; i++) {
      const row = document.createElement("p");
      row.textContent = `Row ${i}`;
      row.style.padding = "12px 0";
      if (i === 60) row.id = "last-row";
      main.appendChild(row);
    }
  });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

  const last = await page.locator("#last-row").boundingBox();
  const nav = await page.getByRole("navigation", { name: "Main" }).locator("ul").boundingBox();
  expect(last!.y + last!.height).toBeLessThanOrEqual(nav!.y);
});

test("inbox badge stays hidden while the count is zero", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("to review")).toHaveCount(0);
});
