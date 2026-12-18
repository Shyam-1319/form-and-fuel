import { test, expect } from "@playwright/test";
test("Fueling shares journal entries, plans, targets and shopping checks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/demo/fueling");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(
    page.getByRole("heading", { name: "Fueling", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".fuel .fhero").first()).toHaveText(/1,?065/);
  await page.screenshot({ path: "artifacts/private/fuel-desktop.png" });
  const entry = page.getByLabel("Tell your nutritionist what you ate…");
  expect(await entry.evaluate((el) => el.clientWidth)).toBeGreaterThan(250);
  await button("+250 ml").click();
  await button("Electrolytes").click();
  await page
    .getByLabel("Tell your nutritionist what you ate…")
    .fill("Synthetic fruit bowl");
  await button("Estimate meal").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await button("Save meal").click();
  await expect(
    page.getByText("Synthetic fruit bowl", { exact: true }),
  ).toBeVisible();
  await button("Plan this week").click();
  await expect(page.locator(".dayTotal")).toHaveCount(7);
  await page.getByLabel("Mon Breakfast servings").selectOption("2");
  await button("3. Grocery List").click();
  const first = page.locator(".aisle input").first();
  await first.check();
  await page.getByRole("link", { name: "Food history", exact: true }).click();
  await expect(
    page.getByText("Synthetic fruit bowl", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Fueling" })
    .click();
  await expect(button("Electrolytes ✓")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button("3. Grocery List").click();
  await expect(first).toBeChecked();
  await page.getByRole("link", { name: "Edit targets" }).click();
  await page.getByLabel("Training day").selectOption("Tempo");
  await page.getByLabel("Calories (kcal)", { exact: true }).fill("2400");
  await button("Save targets").click();
  await expect(page.getByRole("status")).toContainText("saved");
  await page.getByRole("link", { name: /Back to Fueling/ }).click();
  await page.getByRole("button", { name: /Tempo/ }).click();
  await expect(page.locator(".goal")).toContainText(/2,?400/);
  for (const width of [1440, 1100, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of [
      "1. This Week’s Meals",
      "2. 7-Day Plan",
      "3. Grocery List",
      "4. Import Reels",
    ]) {
      await button(name).click();
      if (width === 390 && name === "2. 7-Day Plan") {
        expect(await entry.evaluate((el) => el.clientWidth)).toBeGreaterThan(
          160,
        );
        await expect(
          page.getByRole("navigation", { name: "Fueling shortcuts" }),
        ).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: "artifacts/private/fuel-mobile.png" });
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
});
