import { expect, test } from "@playwright/test";

test("signed-out visitors to Home land on sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/See what you actually bought/);
});

test("protected routes remember where you were going", async ({ page }) => {
  for (const path of ["/transactions", "/inbox", "/settings", "/onboarding"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=${encodeURIComponent(path)}$`));
  }
});

test("sign-in page shows the pitch, how it works, privacy and the Google button", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("list", { name: "How it works" }).getByRole("listitem")).toHaveCount(
    3,
  );
  await expect(page.getByText(/no SMS reading, no bank passwords/)).toBeVisible();
  const google = page.getByTestId("google-sign-in");
  await expect(google).toBeVisible();
  await expect(google).toHaveText(/Continue with Google/);
  const box = await google.boundingBox();
  expect(box!.width).toBeGreaterThan(300);
  // No bottom nav before sign-in.
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
});

test("a cancelled Google sign-in explains what happened", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied");
  await expect(page).toHaveURL(/\/sign-in\?error=cancelled$/);
  await expect(page.getByText(/Sign-in was cancelled/)).toBeVisible();
});

test("the OAuth callback refuses to redirect off-site", async ({ page }) => {
  await page.goto("/auth/callback?code=bogus&next=//evil.test");
  await expect(page).toHaveURL(/\/sign-in\?error=failed$/);
});

test("theme follows the phone setting and a saved choice persists", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/sign-in");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.evaluate(() => localStorage.setItem("kharcha-theme", "light"));
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("manifest and icons are served without signing in", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBe("Kharcha");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  expect((await request.get("/icons/icon-192.png")).ok()).toBe(true);
});
