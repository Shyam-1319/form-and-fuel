import { test, expect } from "@playwright/test";
test("food history searches ingredients and clears on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/history");
  await expect(page).toHaveURL(/\/demo\/fueling\?view=history$/);
  await expect(
    page.getByRole("button", { name: "History", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page
      .getByRole("navigation", { name: "Fueling shortcuts" })
      .getByRole("link", { name: /history/i }),
  ).toHaveCount(0);
  await page.screenshot({ path: "artifacts/private/history-mobile.png" });
  const search = page.getByRole("searchbox", { name: "Search food history" });
  await search.fill("granola");
  await expect(page.locator(".history-row").first()).toContainText(/granola/i);
  const from = page.getByLabel("From", { exact: true });
  await from.fill("2020-01-01");
  await page
    .locator(".history-row")
    .first()
    .getByRole("link", { name: "Edit", exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Meal name").fill("Edited granola");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(search).toHaveValue("granola");
  await expect(from).toHaveValue("2020-01-01");
  const edited = page
    .locator(".history-row")
    .filter({ hasText: "Edited granola" });
  await expect(edited).toHaveCount(1);
  await edited.getByRole("link", { name: "Log again" }).click();
  await expect(page.getByRole("dialog").getByLabel("Meal name")).toHaveValue(
    "Edited granola",
  );
  await page.getByRole("link", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(search).toHaveValue("granola");
  await expect(
    page
      .locator(".history-row")
      .filter({ hasText: "Roasted vegetable grain bowl" }),
  ).toHaveCount(0);
  await search.fill("no matching meal xyz");
  await expect(search).toHaveValue("no matching meal xyz");
  await expect(page.locator(".history-row")).toHaveCount(0);
  await expect(page.getByText(/No matching meals found/)).toBeVisible();
  await search.fill("");
  await expect(page.locator(".history-row").first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("History joins Day and Week, including old saved recipe bookmarks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/demo/fueling");
  const main = page.getByRole("navigation", { name: "Main navigation" });
  await expect(main.getByRole("link", { name: "Fueling" })).toBeVisible();
  await expect(main.getByRole("link", { name: /history/i })).toHaveCount(0);
  const views = page.getByRole("group", { name: "Fueling view" });
  await views.getByRole("button", { name: "Week" }).click();
  await views.getByRole("button", { name: "History" }).click();
  await expect(
    page.getByRole("heading", { name: "Food history" }),
  ).toBeVisible();
  await page.screenshot({ path: "artifacts/private/history-desktop.png" });
  await page.goBack();
  await expect(views.getByRole("button", { name: "Week" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto("/demo/history?recipes=1");
  await expect(
    page.getByRole("button", { name: "Recipes & saved meals" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Load in meal editor" }).first().click();
  await page.getByRole("link", { name: "Close meal editor" }).click();
  await expect(
    page.getByRole("button", { name: "Recipes & saved meals" }),
  ).toHaveAttribute("aria-pressed", "true");
  await views.getByRole("button", { name: "Day" }).click();
  await expect(page.getByLabel("Fueling date")).toBeVisible();
});
