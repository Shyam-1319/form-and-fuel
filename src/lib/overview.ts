import { z } from "zod";
import { addDays, daySchema, type Entry } from "./domain";
import { dayIndex, startOfWeek } from "./fueling";
const score = z.number().min(0).max(100);
export const checkSchema = z.object({
  sleep: z.number().positive().max(1440).optional(),
  hrv: z.number().positive().max(2000).optional(),
  rhr: z.number().positive().max(300).optional(),
  readiness: score.optional(),
  load: z.number().min(0).max(10000).optional(),
  battery: score.optional(),
  km: z.number().min(0).max(5000).optional(),
  session: z.string().trim().max(70).optional(),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  done: z.boolean().optional(),
  easy: z.boolean().optional(),
  dismissed: z.boolean().optional(),
  target: z.number().min(0).max(10000).optional(),
  event: daySchema.nullable().optional(),
});
export type Check = z.infer<typeof checkSchema>;
export type CheckDays = Record<string, { revision: number; data: Check }>;
export type Reading = {
  date: string;
  sleep?: number;
  hrv?: number;
  rhr?: number;
  readiness?: number;
  load?: number;
  recovery?: number;
  recoveryInputs?: number;
  battery?: number;
  km?: number;
  minutes?: number;
};
export const metrics = [
  "sleep",
  "hrv",
  "rhr",
  "readiness",
  "recovery",
  "battery",
] as const;
export type Metric = (typeof metrics)[number];
export function normal(values: (number | undefined)[]) {
  const v = values.filter((x): x is number => x != null && Number.isFinite(x));
  if (!v.length) return;
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(
    v.reduce((sum, x) => sum + (x - avg) ** 2, 0) / v.length,
  );
  return { avg, lo: Math.max(0, avg - sd), hi: avg + sd, count: v.length };
}
// A morning estimate uses only data available through that morning. Keep
// provider/manual readiness independent, including in historical comparisons.
export const factors = [
  { key: "hrv", weight: 30, direction: 1 },
  { key: "sleep", weight: 30, direction: 1 },
  { key: "rhr", weight: 25, direction: -1 },
  { key: "load", weight: 15, direction: -1 },
] as const;
export const recoveryLookback = 30 + 14 + 1;
export function estimateRecovery(history: Reading[], index: number) {
  const parts = factors.map(({ key, weight, direction }) => {
    const at = index - (key === "load" ? 1 : 0);
    const value = history[at]?.[key];
    const reference = normal(
      history.slice(Math.max(0, at - 14), at).map((r) => r[key]),
    );
    let points: number | undefined;
    if (
      value != null &&
      Number.isFinite(value) &&
      reference &&
      reference.count >= 3
    ) {
      // Bound sensitivity to very small variation and individual outliers.
      const spread = Math.max(
        reference.hi - reference.avg,
        reference.avg * 0.1,
        1,
      );
      const change = (direction * (value - reference.avg)) / spread;
      points = Math.min(100, Math.max(0, 70 + 20 * change));
    }
    return { key, weight, value, reference, points };
  });
  const used = parts.filter((p) => p.points != null);
  const total = used.reduce((s, p) => s + p.weight, 0);
  const score =
    used.length < 3
      ? undefined
      : Math.round(used.reduce((s, p) => s + p.weight * p.points!, 0) / total);
  return { parts, score, count: used.length };
}
export function overviewData(
  today: string,
  days: CheckDays,
  wellness: Entry<"wellness">[],
  activities: Entry<"activity">[],
) {
  // Include the earlier input windows for all 31 days of the chart.
  const history: Reading[] = Array.from(
    { length: recoveryLookback + 1 },
    (_, i) => {
      const date = addDays(today, i - recoveryLookback);
      const w = wellness.find((e) => e.date === date)?.data;
      const records = activities.filter((e) => e.date === date);
      const a = records.filter((e) => e.data.metres != null);
      const timed = records.filter((e) => e.data.seconds != null);
      const manual = days[date]?.data;
      return {
        date,
        load:
          manual?.load ??
          (records.length && records.every((e) => e.data.trainingLoad != null)
            ? records.reduce((sum, e) => sum + e.data.trainingLoad!, 0)
            : undefined),
        minutes: timed.length
          ? timed.reduce((s, e) => s + e.data.seconds!, 0) / 60
          : undefined,
        sleep:
          manual?.sleep ?? (w?.sleepSeconds ? w.sleepSeconds / 60 : undefined),
        hrv:
          manual?.hrv ??
          w?.hrv.find((h) => h.type === "rMSSD" && h.value > 0)?.value,
        rhr: manual?.rhr ?? (w?.restingHR || undefined),
        readiness: manual?.readiness ?? w?.readiness ?? undefined,
        battery: manual?.battery,
        km:
          manual?.km ??
          (a.length
            ? a.reduce((s, e) => s + e.data.metres!, 0) / 1000
            : undefined),
      };
    },
  );
  const recovery = estimateRecovery(history, recoveryLookback);
  const series = history.slice(-31).map((day, i) => {
    const result =
      i === 30
        ? recovery
        : estimateRecovery(history, i + recoveryLookback - 30);
    return { ...day, recovery: result.score, recoveryInputs: result.count };
  });
  const prior = series.slice(-15, -1),
    now = series.at(-1)!;
  const base = Object.fromEntries(
    metrics.map((k) => [k, normal(prior.map((d) => d[k]))]),
  ) as Record<Metric, ReturnType<typeof normal>>;
  const monday = startOfWeek(today);
  const week: Reading[] = Array.from(
    { length: 7 },
    (_, i) =>
      series.find((d) => d.date === addDays(monday, i)) ?? {
        date: addDays(monday, i),
      },
  );
  const elapsed = week.slice(0, dayIndex(today) + 1);
  const total = (dates: Pick<Reading, "km">[]) =>
    dates.reduce((n, d) => n + (d.km ?? 0), 0);
  const full = (dates: Pick<Reading, "km">[]) =>
    dates.every((d) => d.km != null) ? total(dates) : undefined;
  const current = elapsed.some((d) => d.km != null)
    ? total(elapsed)
    : undefined;
  const comparable = normal(
    [7, 14].map((offset) =>
      full(
        elapsed.map((d) =>
          series.find((s) => s.date === addDays(d.date, -offset))!,
        ),
      ),
    ),
  );
  const volume = normal([full(prior.slice(0, 7)), full(prior.slice(7))]);
  const duration = normal(
    [prior.slice(0, 7), prior.slice(7)].map((ds) =>
      ds.every((d) => d.minutes != null)
        ? ds.reduce((s, d) => s + d.minutes!, 0)
        : undefined,
    ),
  );
  return {
    recovery,
    series,
    now,
    base,
    week,
    current,
    volume,
    duration,
    comparable,
    complete: full(elapsed) != null,
    coverage: elapsed.filter((d) => d.km != null).length,
  };
}
export function delta(
  value: number | undefined,
  b: ReturnType<typeof normal>,
  unit: string,
) {
  if (value == null || !b) return "—";
  const diff = Number((value - b.avg).toFixed(1));
  return (diff > 0 ? "+" : "") + diff + unit;
}
export const formatSleep = (min: number) =>
  Math.floor(Math.round(min) / 60) +
  "h " +
  String(Math.round(min) % 60).padStart(2, "0") +
  "m";
export function shapeRoute(points: unknown) {
  if (!Array.isArray(points) || points.length < 2) return [];
  const good = points.filter(
    (p): p is [number, number] =>
      Array.isArray(p) &&
      Number.isFinite(p[0]) &&
      Number.isFinite(p[1]) &&
      Math.abs(p[0]) <= 90 &&
      Math.abs(p[1]) <= 180,
  );
  if (good.length < 2) return [];
  const cos = Math.cos((good[0][0] * Math.PI) / 180);
  const xy = good
    .filter(
      (_, i) => i % Math.ceil(good.length / 180) === 0 || i === good.length - 1,
    )
    .map(([lat, lon]) => [lon * cos, -lat]);
  const xs = xy.map((p) => p[0]),
    ys = xy.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  if (!w && !h) return [];
  const scale = Math.min(158 / w, 78 / h);
  return xy.map(([a, b]) => [
    Math.round(90 + (a - x - w / 2) * scale),
    Math.round(50 + (b - y - h / 2) * scale),
  ]);
}
