import { test, expect, type BrowserContext } from "@playwright/test";
import { defaults, emptyExercise } from "../../src/lib/domain";

// Exercise the real signed-in storage path without using anyone's records.
async function fixture(context: BrowserContext) {
  const state = {
    user: "test-account",
    failed: false,
    requests: [] as string[],
  };
  const date = "2026-05-12";
  const plan = {
    kind: "plan",
    id: "sample-plan",
    date,
    createdAt: date,
    updatedAt: date,
    data: {
      title: "Strength",
      days: ["Day A", "Day B"].map((day) => ({
        day,
        week: "1",
        notes: "",
        exercises: [
          { ...emptyExercise(), name: "Squat", sets: "2", mode: "strength" },
        ],
      })),
    },
  };
  await context.route("**/api/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.pathname === "/api/auth/get-session")
      return route.fulfill({ json: { user: { id: state.user } } });
    if (url.pathname === "/api/auth/sign-out")
      return route.fulfill({ json: {} });
    if (url.pathname === "/api/settings")
      return route.fulfill({
        json: {
          ...defaults,
          displayName: "Test",
          onboarded: true,
          timezone: "UTC",
          units: "metric",
        },
      });
    if (url.pathname === "/api/records") {
      if (req.method() === "POST") {
        const body = req.postDataJSON();
        state.requests.push(body.requestId);
        if (state.failed)
          return route.fulfill({
            status: 503,
            json: { error: "Please try again" },
          });
        return route.fulfill({
          json: {
            ...body,
            id: "session-one",
            createdAt: date,
            updatedAt: date,
          },
        });
      }
      return route.fulfill({
        json: {
          items: url.searchParams.get("kind") === "plan" ? [plan] : [],
          cursor: null,
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  return state;
}

test("typing survives immediate tab close, separate days and failed completion", async ({
  page,
  context,
}) => {
  const state = await fixture(context);
  await page.goto("/workouts");
  await page.getByLabel("Squat set 1 weight (kg)").fill("32.5");
  await page
    .getByRole("combobox", { name: "Workout", exact: true })
    .selectOption("1");
  await expect(page.getByLabel("Squat set 1 weight (kg)")).toHaveValue("");
  await page.getByRole("button", { name: "Plates", exact: true }).click();
  await page.getByLabel("Squat set 1 plates").fill("4");
  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await page.getByLabel("Squat notes").fill("Seat 5");
  await page.getByLabel("Workout diary").fill("Slow negatives");
  await page.getByText("Workout details", { exact: true }).click();
  await page.getByLabel("Date", { exact: true }).fill("2026-05-11");
  await page.getByLabel("Squat set 1 reps").fill("12");
  await page.close();
  const reopened = await context.newPage();
  await reopened.setViewportSize({ width: 360, height: 800 });
  await reopened.goto("/workouts");
  await expect(reopened.getByText(/Draft restored/)).toBeVisible();
  await expect(
    reopened.getByRole("combobox", { name: "Workout", exact: true }),
  ).toHaveValue("1");
  await expect(reopened.getByLabel("Squat set 1 reps")).toHaveValue("12");
  await expect(reopened.getByLabel("Squat set 1 plates")).toHaveValue("4");
  await expect(reopened.getByLabel("Workout diary")).toHaveValue(
    "Slow negatives",
  );
  await expect(reopened.getByText("2026-05-11", { exact: true })).toBeVisible();
  await reopened.screenshot({ path: "artifacts/private/workout-draft.png" });
  await reopened
    .getByRole("button", { name: "Edit note", exact: true })
    .click();
  await expect(reopened.getByLabel("Squat notes")).toHaveValue("Seat 5");
  expect(state.requests).toHaveLength(0);
  state.failed = true;
  const save = reopened.getByRole("button", { name: "Save completed session" });
  await save.click();
  await expect(reopened.getByText("Please try again")).toBeVisible();
  await reopened.reload();
  await expect(reopened.getByLabel("Squat set 1 reps")).toHaveValue("12");
  state.failed = false;
  await save.click();
  await expect(reopened.getByText("Workout saved.")).toBeVisible();
  expect(state.requests).toHaveLength(2);
  expect(state.requests[0]).toBeTruthy();
  expect(state.requests[0]).toBe(state.requests[1]);
  await reopened.reload();
  await expect(reopened.getByLabel("Squat set 1 weight (kg)")).toHaveValue(
    "32.5",
  );
  await reopened
    .getByRole("combobox", { name: "Workout", exact: true })
    .selectOption("1");
  await expect(reopened.getByLabel("Squat set 1 reps")).toHaveValue("");
});

test("drafts are account-specific, survive navigation, and clear on discard or sign-out", async ({
  context,
  page,
}) => {
  const state = await fixture(context);
  await page.goto("/workouts");
  const weight = page.getByLabel("Squat set 1 weight (kg)");
  await weight.fill("27.5");
  await page
    .getByRole("button", { name: "Completed sessions", exact: true })
    .click();
  await expect(
    page.getByText("No completed sessions recorded yet."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Workout", exact: true }).click();
  await expect(weight).toHaveValue("27.5");
  state.user = "second-account";
  await page.reload();
  await expect(weight).toHaveValue("");
  await weight.fill("12");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Discard draft" }).click();
  await page.reload();
  await expect(weight).toHaveValue("");
  state.user = "test-account";
  await page.reload();
  await expect(weight).toHaveValue("27.5");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/");
  await page.goto("/workouts");
  await expect(weight).toHaveValue("");
});

test("manual workout resumes after closing the editor and refreshing", async ({
  context,
  page,
}) => {
  await fixture(context);
  await page.goto("/workouts");
  await page.getByRole("button", { name: "Log session", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("+ Add exercise", { exact: true }).click();
  await dialog.getByLabel("New exercise set 1 weight (kg)").fill("42");
  await dialog.getByLabel("Workout diary").fill("Unplanned session");
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Resume session" }).click();
  await expect(dialog.getByLabel("New exercise set 1 weight (kg)")).toHaveValue(
    "42",
  );
  await expect(dialog.getByLabel("Workout diary")).toHaveValue(
    "Unplanned session",
  );
  await dialog.getByRole("button", { name: "Save completed session" }).click();
  await expect(
    page.getByText("Unplanned session", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log session", exact: true }),
  ).toBeVisible();
});

test("demo draft survives reload without sharing an account's storage", async ({
  page,
}) => {
  await page.goto("/demo/workouts");
  const reps = page.getByLabel("Goblet squat set 1 reps");
  await reps.fill("7");
  await page.reload();
  await expect(reps).toHaveValue("7");
  await page.getByRole("button", { name: /Reset demo/ }).click();
  await expect(reps).toHaveValue("");
  await page.reload();
  await expect(reps).toHaveValue("");
});

test("storage failure is visible and still allows an explicit save", async ({
  context,
  page,
}) => {
  const state = await fixture(context);
  await page.addInitScript(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("form-fuel:workout:"))
        throw new DOMException("Full", "QuotaExceededError");
      store.call(this, key, value);
    };
  });
  await page.goto("/workouts");
  await page.getByLabel("Squat set 1 reps").fill("8");
  await expect(page.getByRole("alert")).toContainText("Draft unavailable");
  await expect(page.getByLabel("Squat set 1 reps")).toHaveValue("8");
  await page.getByRole("button", { name: "Save completed session" }).click();
  await expect(page.getByText("Workout saved.")).toBeVisible();
  expect(state.requests).toHaveLength(1);
});
