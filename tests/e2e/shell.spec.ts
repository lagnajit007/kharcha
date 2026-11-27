import { expect, test } from "@playwright/test";

const routes = [
  { path: "/", heading: "Home" },
  { path: "/transactions", heading: "Payments" },
  { path: "/add", heading: "Add a payment" },
  { path: "/inbox", heading: "Inbox" },
  { path: "/insights", heading: "Insights" },
  { path: "/settings", heading: "Settings" },
];

for (const { path, heading } of routes) {
  test(`${path} renders its stub with room for the bottom nav`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    const padding = await page.locator("main").evaluate((el) => getComputedStyle(el).paddingBottom);
    expect(padding).toBe("112px");
  });
}

test("home links navigate to each tab", async ({ page }) => {
  await page.goto("/");
  for (const [label, heading] of [
    ["Payments", "Payments"],
    ["Add", "Add a payment"],
    ["Inbox", "Inbox"],
    ["Insights", "Insights"],
  ]) {
    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Sections" })
      .getByRole("link", { name: label })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("profile icon opens settings", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Profile and settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

test("theme follows the system, toggles, and persists across reloads", async ({ page }) => {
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

test("manifest is served for install", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBe("Kharcha");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
});

test("UI Arc CSS modules are applied (not stripped by the Tailwind loader)", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("main section").first();
  await expect(section).toHaveAttribute("class", /\w/);
  expect(await section.evaluate((el) => getComputedStyle(el).textAlign)).toBe("center");
});
