import { expect, test, type Page } from "@playwright/test";

async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

test("old health links open Home trends and activities with no extra menu item", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/demo/health");
  await expect(page).toHaveURL(/\/demo#health$/);
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: /health|recovery/i }),
  ).toHaveCount(0);
  const panel = page.getByRole("region", { name: "Health records" });
  await expect(
    panel.getByRole("heading", { name: "Sleep, over time" }),
  ).toBeInViewport();
  for (const name of [
    "Recorded sleep",
    "rMSSD observations",
    "SDNN observations",
    "Recorded steps",
  ]) {
    await expect(panel.locator('[aria-label^="' + name + '"]')).toBeVisible();
  }
  await expect(
    panel.getByText("Workout calories", { exact: true }),
  ).toBeVisible();
  await expect(panel.getByText(/Latest wellness source date/)).toBeVisible();
  await page.screenshot({ path: "artifacts/private/home-health.png" });
  await panel.getByRole("link", { name: "Activities" }).click();
  await expect(
    panel.getByRole("heading", { name: "Wearable activities" }),
  ).toBeVisible();
  await expect(panel.getByText("Workout kcal")).toBeVisible();
  const toggle = page.getByRole("link", { name: "Health & recovery" });
  await toggle.click();
  await expect(panel).toBeHidden();
  await page.getByRole("link", { name: "Health trends" }).click();
  await expect(toggle).toBeInViewport();
  await expect(panel).toBeVisible();
});

test("Fueling opens the Home water journal and both journals allow changes on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/demo/fueling");
  await page.getByRole("link", { name: /Manage water logs/ }).click();
  await expect(page).toHaveURL(/\/demo#water$/);
  const panel = page.getByRole("region", { name: "Health records" });
  await expect(panel.getByText("Water journal")).toBeInViewport();
  for (const [kind, value, changed, unit] of [
    ["water", "376", "377", "ml"],
    ["weight", "78.3", "78.4", "kg"],
  ]) {
    await panel.getByRole("link", { name: kind }).click();
    await panel.getByRole("button", { name: "+ Log " + kind }).click();
    const amount = page.getByLabel("Amount (" + unit + ")", { exact: true });
    const save = page.getByRole("button", { name: "Save " + kind });
    await amount.fill(value);
    await save.click();
    const row = (amount: string) =>
      panel.locator(".history-row").filter({ hasText: amount + " " + unit });
    await row(value).getByText("Edit").click();
    await amount.fill(changed);
    await save.click();
    await expect(row(changed)).toBeVisible();
    await fits(page);
    page.once("dialog", (d) => d.accept());
    await row(changed).getByText("Delete").click();
    await expect(row(changed)).toHaveCount(0);
  }
  await panel.getByRole("link", { name: "Trends" }).click();
  await fits(page);
  await page.screenshot({ path: "artifacts/private/health-mobile.png" });
  await panel.getByRole("link", { name: "Activities" }).click();
  await fits(page);
});

test("workout views fit both screens and exercise search stays in history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/demo/workouts");
  await expect(
    page.getByRole("region", { name: "Goblet squat" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "artifacts/private/training.png" });
  await fits(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await fits(page);
  await page.screenshot({ path: "artifacts/private/training-mobile.png" });
  await page
    .getByRole("button", { name: "Exercise history", exact: true })
    .click();
  await page.getByLabel("Find an exercise").fill("Missing exercise 777");
  await expect(page.getByText("Goblet squat", { exact: true })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Completed sessions", exact: true })
    .click();
  await expect(
    page.getByText("Goblet squat", { exact: true }).first(),
  ).toBeVisible();
  await fits(page);
  await page.getByRole("button", { name: "Workout", exact: true }).click();
  await page.getByRole("button", { name: "Use dark theme" }).click();
  await page.setViewportSize({ width: 1024, height: 850 });
  await page.screenshot({ path: "artifacts/private/training-dark.png" });
  await fits(page);
});
