import { z } from "zod";
import {
  addDays,
  dayTypes,
  nutrients,
  scaleFoods,
  totals,
  type Settings,
  type Entry,
  type Food,
} from "./domain";

export const sessions = [
  "Flexible",
  "Run",
  "Strength",
  "Mobility",
  "Rest",
] as const;
export const slots = ["Breakfast", "Lunch", "Dinner"] as const;
export const weekSchema = z.object({
  days: z
    .array(
      z.object({
        type: z.enum(dayTypes),
        session: z.enum(sessions),
        electrolytes: z.boolean(),
        meals: z
          .array(
            z.object({
              recipe: z.string().uuid(),
              servings: z.number().positive().max(10),
            }),
          )
          .max(3),
      }),
    )
    .length(7),
  checked: z.array(z.string().max(240)).max(1400),
});
export type Week = z.infer<typeof weekSchema>;
export type WeekState = { revision: number; data: Week };
export type Recipe = Entry<"recipe">;
export type DayType = Week["days"][number]["type"];
export function blankWeek(): WeekState {
  return {
    revision: 0,
    data: {
      checked: [],
      days: Array.from({ length: 7 }, () => ({
        type: "Rest",
        session: "Flexible",
        electrolytes: false,
        meals: [],
      })),
    },
  };
}
export const dayIndex = (date: string) =>
  (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
export const startOfWeek = (date: string) => addDays(date, -dayIndex(date));
export const goal = (settings: Settings, type: DayType) =>
  settings.dayTargets?.[type] ?? settings.targets;
export const serving = (r: Recipe, n = 1) =>
  totals(scaleFoods(r.data.foods, n / r.data.servings));
export function balance(
  week: Week,
  recipes: Recipe[],
  settings: Settings,
  only?: number,
) {
  const available = recipes
    .map((r) => ({ r, s: serving(r) }))
    .filter(({ s }) => s.calories > 0);
  if (!available.length)
    throw Error("Add a recipe with nutrition values first.");
  week.days.forEach((day, index) => {
    if (only !== undefined && index !== only) return;
    const t = goal(settings, day.type),
      sum = totals([]);
    day.meals = slots.map((slot, j) => {
      let best = Infinity,
        choice = { recipe: "", servings: 1 },
        macros = sum;
      for (let i = 0; i < available.length; i++) {
        const { r, s } = available[(i + j + index) % available.length];
        for (let q = 1; q <= 12; q++) {
          const n = q / 4;
          const score =
            nutrients.reduce(
              (v, k, m) =>
                v +
                [3, 1.5, 1, 1, 0.25][m] *
                  ((sum[k] + n * s[k] - (t[k] * (j + 1)) / 3) /
                    Math.max(1, t[k])) **
                    2,
              0,
            ) +
            (r.data.category && r.data.category !== slot ? 0.05 : 0) +
            (r.data.prepInfo && r.data.prepInfo.best !== day.type ? 0.025 : 0);
          if (score < best) {
            choice = { recipe: r.id, servings: n };
            best = score;
            macros = s;
          }
        }
      }
      for (const k of nutrients) sum[k] += macros[k] * choice.servings;
      return choice;
    });
  });
}
function aisleFor(name: string) {
  if (/milk|yogurt|curd|paneer|cheese|butter|cream/i.test(name)) return "Dairy";
  if (/meat|salmon|fish|tofu|egg|chicken|beef|whey|prawn/i.test(name))
    return "Protein";
  if (
    /tomato|apple|vegetable|pepper|avocado|banana|spinach|berr|onion|carrot|potato|fruit|garlic|greens/i.test(
      name,
    )
  )
    return "Produce";
  return "Pantry";
}
export function groceries(week: Week, recipes: Recipe[]) {
  const items = new Map<
    string,
    { name: string; unit: string; quantity: number; aisle: string }
  >();
  for (const day of week.days)
    for (const m of day.meals) {
      const r = recipes.find((x) => x.id === m.recipe)?.data;
      if (!r) continue;
      const ingredients = r.prepInfo?.ingredients.length
        ? r.prepInfo.ingredients
        : r.foods.map((f: Food) => ({ ...f, aisle: aisleFor(f.name) }));
      for (const x of ingredients) {
        const key = [x.aisle, x.name.trim(), x.unit.trim()]
          .join("|")
          .toLowerCase();
        const row = items.get(key) ?? {
          name: x.name,
          unit: x.unit,
          aisle: x.aisle,
          quantity: 0,
        };
        row.quantity += (x.quantity * m.servings) / r.servings;
        items.set(key, row);
      }
    }
  return Array.from(items, ([key, item]) => ({
    ...item,
    key: key + "|" + item.quantity.toFixed(3),
  }));
}
