import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
test("plate counts and diary notes survive workout logging, history and editing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/workouts");
  const card = page.getByRole("region", { name: "Goblet squat", exact: true });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const plates = card.getByRole("button", { name: "Plates", exact: true });
  await plates.click();
  await expect(card.getByText("20 kg × 10", { exact: true })).toHaveCount(3);
  await card.getByLabel("Goblet squat set 1 plates").fill("4");
  await card.getByLabel("Goblet squat set 1 reps").fill("12");
  await card.getByRole("button", { name: "Add note" }).click();
  await card.getByLabel("Goblet squat notes").fill("Seat 3");
  page.once("dialog", (d) => d.dismiss());
  await card.getByRole("button", { name: "Weight", exact: true }).click();
  await expect(card.getByLabel("Goblet squat set 1 plates")).toHaveValue("4");
  await card.screenshot({ path: "artifacts/private/plate-workout.png" });
  await page
    .getByLabel("Workout diary")
    .fill("Test session\nNext time try another set");
  await button("Save completed session").click();
  await button("Log another workout").click();
  await expect(plates).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByText("4 plates × 12", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(card.getByText("Last time · Seat 3")).toBeVisible();
  await expect(page.getByLabel("Workout diary")).toHaveValue("");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await button("Completed sessions").click();
  const saved = page
    .locator("section.card")
    .filter({ hasText: "Test session" });
  await expect(saved).toContainText("12 reps · 4 plates");
  await expect(saved).toContainText("Seat 3");
  await saved.getByRole("button", { name: "Edit actual session" }).click();
  const dialog = page.getByRole("dialog", { name: "Your workout" });
  await expect(dialog.getByLabel("Workout diary")).toHaveValue(
    "Test session\nNext time try another set",
  );
  await dialog.getByRole("button", { name: "Edit note", exact: true }).click();
  await expect(dialog.getByLabel("Goblet squat notes")).toHaveValue("Seat 3");
  await dialog.getByLabel("Goblet squat set 1 plates").fill("5");
  await dialog.getByLabel("Workout diary").fill("Updated session");
  await dialog.getByRole("button", { name: "Save completed session" }).click();
  await expect(
    page.getByText("Updated session", { exact: true }),
  ).toBeVisible();
  await button("Exercise progress").click();
  const selector = page.getByRole("combobox", { name: "Exercise to track" });
  const key = await selector
    .locator("option")
    .filter({ hasText: "Goblet squat" })
    .getAttribute("value");
  await selector.selectOption(key!);
  await expect(page.locator(".exercise-progress-stats")).toContainText(
    "5 plates × 12 reps",
  );
});
test("exercise progress selects exact movement histories on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/workouts");
  await page
    .getByRole("button", { name: "Exercise progress", exact: true })
    .click();
  const selector = page.getByRole("combobox", { name: "Exercise to track" });
  const goblet = await selector
    .locator("option")
    .filter({ hasText: "Goblet squat" })
    .getAttribute("value");
  await selector.selectOption(goblet!);
  await expect(
    page
      .locator(".exercise-progress-stats")
      .getByText("20 kg × 10 reps", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("table", { name: "Exercise progress history" })
      .locator("tbody tr"),
  ).toHaveCount(4);
  await expect(page.getByText("30 total reps", { exact: true })).toBeVisible();
  const pushup = await selector
    .locator("option")
    .filter({ hasText: "Push-up" })
    .getAttribute("value");
  await selector.selectOption(pushup!);
  await expect(page.getByText("10 reps", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Not enough weight data", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  mkdirSync("artifacts/private", { recursive: true });
  await page.screenshot({
    path: "artifacts/private/exercise-progress-mobile.png",
    fullPage: true,
  });
});
