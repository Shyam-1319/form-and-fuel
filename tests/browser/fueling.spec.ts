import { test, expect } from "@playwright/test";
import { defaults } from "../../src/lib/domain";
import { blankWeek } from "../../src/lib/fueling";
test("signed-in Fueling checks consent before estimation and waits for confirmation to save", async ({
  page,
}) => {
  let estimates = 0,
    writes = 0;
  await page.route("**/api/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    let json: unknown;
    if (path === "/api/auth/get-session") json = { user: { id: "synthetic" } };
    else if (path === "/api/settings")
      json = {
        ...defaults,
        displayName: "Test",
        onboarded: true,
        timezone: "UTC",
      };
    else if (path === "/api/fueling/week") json = blankWeek();
    else if (path === "/api/records" && request.method() === "GET")
      json = { items: [], cursor: null };
    else if (path === "/api/ai") {
      expect(request.postDataJSON()).toMatchObject({
        consent: true,
        description: "Test oats",
        kind: "meal",
      });
      estimates++;
      json = {
        foods: [
          {
            name: "Oats",
            quantity: 40,
            unit: "g",
            calories: 150,
            protein: 5,
            carbs: 27,
            fat: 3,
            fiber: 4,
          },
        ],
        assumptions: "One bowl",
        uncertainty: "Estimate",
      };
    } else if (path === "/api/records" && request.method() === "POST") {
      writes++;
      const record = request.postDataJSON();
      expect(record).toMatchObject({
        kind: "meal",
        data: { title: "Test oats", method: "Typed", source: "ai" },
      });
      json = {
        ...record,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } else throw Error("Unexpected request " + path);
    await route.fulfill({ json });
  });
  await page.goto("/fueling");
  await page
    .getByLabel("Tell your nutritionist what you ate…")
    .fill("Test oats");
  const estimate = page.getByRole("button", { name: "Estimate meal" });
  await estimate.click();
  await expect(page.getByRole("alert")).toContainText("consent");
  expect(estimates).toBe(0);
  await page.getByRole("checkbox", { name: /Send meal text/ }).check();
  await estimate.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(estimates).toBe(1);
  expect(writes).toBe(0);
  await page.getByRole("button", { name: "Save meal" }).click();
  await expect(page.locator(".fuel .fhero").first()).toHaveText("150");
  expect(writes).toBe(1);
});
test("Fueling accepts dictation only after tapping the microphone", async ({
  page,
}) => {
  await page.addInitScript(() => {
    class TestSpeech {
      onresult?: (e: { results: { transcript: string }[][] }) => void;
      onend?: () => void;
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: "Test dictation" }]] });
          this.onend?.();
        }, 100);
      }
      abort() {
        this.onend?.();
      }
    }
    Object.assign(window, { SpeechRecognition: TestSpeech });
  });
  await page.goto("/demo/fueling");
  const entry = page.getByLabel("Tell your nutritionist what you ate…");
  await expect(entry).toHaveValue("");
  expect(
    await page.evaluate(() =>
      (
        document as Document & {
          featurePolicy?: { allowsFeature(key: string): boolean };
        }
      ).featurePolicy?.allowsFeature("microphone"),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Voice entry" }).click();
  await expect(entry).toHaveValue("Test dictation");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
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
