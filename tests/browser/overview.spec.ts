import { test, expect } from "@playwright/test";
import { addDays } from "../../src/lib/domain";
test("Overview fits the desktop and shares Fueling without simulating missing recovery", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/demo/fueling");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page.getByText("Readiness pending.")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "artifacts/private/overview.png",
    fullPage: true,
  });
  expect(
    await page
      .locator(".ov-grid")
      .evaluate((el) => el.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(900);
  expect(
    await page
      .locator(".sidebar")
      .evaluate((el) => el.getBoundingClientRect().width),
  ).toBe(52);
  const quick = page.getByRole("button", { name: "Quick check-in" });
  await quick.click();
  const date = page.locator("input[type=date]").first();
  const today = await date.inputValue();
  for (const offset of [-2, -1, 0]) {
    if (offset) await date.fill(addDays(today, offset));
    await page.locator("input[name=readiness]").fill(offset ? "82" : "54");
    await page.locator("input[name=km]").fill("4.5");
    if (!offset) {
      await page.getByText("Session & goals").click();
      await page.locator("input[name=session]").fill("Workout");
      await page.locator("input[name=time]").fill("19:00");
      await page.locator("input[name=target]").fill("24");
    }
    await page.getByText("Save check-in").click();
    if (offset) await quick.click();
  }
  await expect(page.getByText("Readiness is 54%.")).toBeVisible();
  await page.screenshot({
    path: "artifacts/private/overview-full.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Swap to easy" }).click();
  await expect(page.getByText("Easy · Workout")).toBeVisible();
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await page.getByRole("button", { name: "Decode Sleep" }).click();
  await expect(page.getByText("Your 14-day normal")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("Log meal or snack").click();
  await expect(page).toHaveURL(/fueling\?meal=log/);
  await page.goBack();
  await expect(page.getByText("Readiness is 54%.")).toBeVisible();
  await page.getByText("Dismiss", { exact: true }).click();
  await page.getByText("Show morning verdict").click();
  await expect(quick).toBeVisible();
});
test("mobile dashboard and drawer fit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/overview");
  await expect(page.getByText("Daily Fueling")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "artifacts/private/overview-phone.png",
    fullPage: true,
  });
  for (const width of [390, 360, 320, 768, 960, 1182, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Quick check-in").click();
  await expect(page.getByText("Save check-in")).toBeVisible();
  await page.screenshot({ path: "artifacts/private/overview-drawer.png" });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Fueling", exact: true }).click();
  await expect(page).toHaveURL(/demo\/fueling/);
});
