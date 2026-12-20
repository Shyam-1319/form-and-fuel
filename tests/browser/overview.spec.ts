import { test, expect } from "@playwright/test";
import { addDays } from "../../src/lib/domain";
test("Home daily log shares water, weight and meal edits with the journal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo");
  const log = page.getByRole("region", { name: "Daily log" });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("+ 250 ml").click();
  await expect(page.getByText("1.75L of 2.5L")).toBeVisible();
  await button("Daily log").click();
  await expect(log).toBeFocused();
  await expect(button("View water history")).toContainText("1.75 L");
  await expect(
    log.getByRole("img", { name: /Daily consumed calories/ }),
  ).toBeVisible();
  await button("Log weight").click();
  await page.getByLabel("Amount (kg)", { exact: true }).fill("73.8");
  await button("Save weight").click();
  await expect(log).toContainText("73.8 kg");
  await log.getByRole("link", { name: /Yogurt, berries/ }).click();
  await expect(page).toHaveURL(/fueling\?edit=/);
  await page.getByLabel("Meal name", { exact: true }).fill("Demo breakfast");
  await button("Save changes").click();
  await expect(page).toHaveURL(/\/demo\/fueling$/);
  await page
    .getByRole("navigation", { name: "Fueling shortcuts" })
    .getByRole("link", { name: "Home" })
    .click();
  await expect(log.getByRole("link", { name: /Demo breakfast/ })).toBeVisible();
  await expect(log).toContainText("73.8 kg");
  await button("Back to top").click();
  await expect(button("Daily log")).toBeInViewport();
});
test("Home fits the desktop and keeps recovery estimates separate from reported readiness", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/demo/fueling");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "Overview" })).toHaveCount(0);
  await nav.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByText(/Recovery est\. \d+\/100\./)).toBeVisible();
  await page
    .getByRole("button", { name: "How is recovery calculated?" })
    .click();
  await expect(
    page.getByRole("dialog").getByText(/3 of 4 inputs/),
  ).toBeVisible();
  await page.getByText("How the score works").click();
  await expect(page.getByText(/Each input starts at 70/)).toBeVisible();
  await page.keyboard.press("Escape");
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
  await page
    .getByRole("button", { name: "How is recovery calculated?" })
    .click();
  await expect(page.getByText(/reported readiness of 54%/)).toBeVisible();
  await page.keyboard.press("Escape");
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
  await expect(page).toHaveURL(/\/demo$/);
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
  await page
    .getByRole("button", { name: "How is recovery calculated?" })
    .click();
  await expect(page.getByRole("dialog").getByText(/Prior load/)).toBeVisible();
  await page.screenshot({ path: "artifacts/private/recovery-drawer.png" });
  await page.keyboard.press("Escape");
  await page.getByText("Quick check-in").click();
  await expect(page.getByText("Save check-in")).toBeVisible();
  await page.screenshot({ path: "artifacts/private/overview-drawer.png" });
  const date = page.locator("input[type=date]").first();
  await date.fill(addDays(await date.inputValue(), -1));
  await page.locator("input[name=load]").fill("0");
  await page.getByText("Save check-in").click();
  await expect(page.getByText(/4 of 4 inputs/)).toBeVisible();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Fueling", exact: true })
    .click();
  await expect(page).toHaveURL(/demo\/fueling/);
});
