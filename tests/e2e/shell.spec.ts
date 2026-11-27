import { expect, test } from "@playwright/test";
import { SIGN_OUT_STATE, requireSignedIn } from "./signed-in";

requireSignedIn();

const routes = [
  { path: "/", heading: "Home" },
  { path: "/transactions", heading: "Payments" },
  { path: "/add", heading: "Add a payment" },
  { path: "/inbox", heading: "Inbox" },
  { path: "/insights", heading: "Insights" },
  { path: "/settings", heading: "Settings" },
];

for (const { path, heading } of routes) {
  test(`${path} renders with room for the bottom nav`, async ({ page }) => {
    await page.goto(path);
    if (path === "/add") {
      // Quick add opens over the page straight away; close it to see the page itself.
      const sheet = page.getByRole("dialog", { name: "Quick add" });
      await expect(sheet).toBeVisible();
      await sheet.getByRole("button", { name: "Close" }).click();
      await expect(sheet).toBeHidden();
    }
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    const padding = await page.locator("main").evaluate((el) => getComputedStyle(el).paddingBottom);
    expect(padding).toBe("112px");
  });
}

test("profile icon opens settings", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Profile and settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

test("theme toggle and Settings control switch and persist the theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.getByTestId("theme-toggle").click();
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");

  await page.goto("/settings");
  await page.getByRole("button", { name: "System" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("UI Arc CSS modules are applied (not stripped by the Tailwind loader)", async ({ page }) => {
  // Settings always shows its "More settings soon" empty state (Home now has data).
  await page.goto("/settings");
  const section = page.locator("main section").filter({ hasText: "More settings soon" }).first();
  await expect(section).toHaveAttribute("class", /\w/);
  expect(await section.evaluate((el) => getComputedStyle(el).textAlign)).toBe("center");
});

test.describe("signing out", () => {
  test.use({ storageState: SIGN_OUT_STATE });

  test("Settings shows the account and signs out", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByText("e2e@kharcha.test")).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/sign-in$/);
  });
});
