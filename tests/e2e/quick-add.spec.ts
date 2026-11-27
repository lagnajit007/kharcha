import { expect, test } from "@playwright/test";
import { requireSignedIn } from "./signed-in";

requireSignedIn();

test("quick add: split across items, save, and the shop is remembered", async ({ page }) => {
  await page.goto("/add");
  const sheet = page.getByRole("dialog", { name: "Quick add" });
  await expect(sheet).toBeVisible();
  // The keypad should be up straight away: the amount has focus.
  await expect(sheet.getByRole("spinbutton", { name: "Amount" })).toBeFocused();

  await sheet.getByRole("spinbutton", { name: "Amount" }).fill("100");
  await sheet.getByLabel("Paid to").fill("Sharma Kirana");
  await sheet.getByRole("button", { name: "BHIM" }).click();

  for (const item of ["Milk", "Bread"]) {
    await sheet.getByLabel("Something else?").fill(item);
    await sheet.getByRole("button", { name: "Add", exact: true }).click();
  }

  // Two items: split evenly, adds up.
  const status = sheet.locator("#split-status");
  await expect(status).toHaveText("Adds up to the total");
  const save = sheet.getByRole("button", { name: "Save" });
  await expect(save).toBeEnabled();

  // Break the split: Save is blocked and says what's missing.
  const bread = sheet.getByRole("spinbutton", { name: "Bread" });
  await bread.fill("30");
  await bread.blur();
  await expect(status).toHaveText("₹20 left to assign");
  await expect(save).toBeDisabled();

  await bread.fill("50");
  await bread.blur();
  await expect(status).toHaveText("Adds up to the total");
  await save.click();

  await expect(page.getByText("Saved ₹100 at Sharma Kirana")).toBeVisible();
  await expect(sheet).toBeHidden();

  // Next time: the shop is a one-tap chip and its UPI app comes back.
  await page.getByRole("button", { name: /Quick add/ }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Sharma Kirana" }).click();
  await expect(sheet.getByLabel("Paid to")).toHaveValue("Sharma Kirana");
  await expect(sheet.getByRole("button", { name: "BHIM" })).toHaveAttribute("aria-pressed", "true");
});

test("quick add needs an amount and a shop before saving", async ({ page }) => {
  await page.goto("/add");
  const sheet = page.getByRole("dialog", { name: "Quick add" });
  const save = sheet.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await sheet.getByRole("spinbutton", { name: "Amount" }).fill("20");
  await expect(save).toBeDisabled();
  await sheet.getByLabel("Paid to").fill("Chai stall");
  await expect(save).toBeEnabled();
});
