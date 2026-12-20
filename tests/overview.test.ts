import { it, expect } from "vitest";
import {
  overviewData,
  normal,
  shapeRoute,
  type CheckDays,
} from "../src/lib/overview";
import { addDays } from "../src/lib/domain";
import { normalizeWellness, normalizeActivity } from "../server/intervals";
const today = "2026-12-20";
it("uses only the previous fourteen days and distinguishes unknown from zero", () => {
  const days: CheckDays = {};
  for (let i = 0; i < 16; i++)
    days[addDays(today, -i)] = {
      revision: 1,
      data: {
        readiness: i === 0 ? 0 : i === 15 ? 100 : 70,
        km: i % 2 === 0 ? 2 : 0,
      },
    };
  const result = overviewData(today, days, [], []);
  expect(result.base.readiness).toEqual({ avg: 70, lo: 70, hi: 70, count: 14 });
  expect(result.now.readiness).toBe(0);
  expect(result.volume).toEqual({ avg: 7, lo: 6, hi: 8, count: 2 });
  expect(result.current).toBe(8);
  delete days[addDays(today, -1)];
  expect(overviewData(today, days, [], []).volume?.count).toBe(1);
  expect(overviewData(today, {}, [], []).current).toBeUndefined();
  expect(normal([5, undefined, 9])).toEqual({ avg: 7, lo: 5, hi: 9, count: 2 });
});
it("never infers readiness from a sleep score or substitutes a different HRV measurement", () => {
  const w = normalizeWellness(
    { id: today, sleepScore: 90, hrvSDNN: 60, sleepSecs: 21600 },
    today,
  );
  expect(w.readiness).toBeNull();
  const row = {
    kind: "wellness" as const,
    date: today,
    id: "1",
    data: w,
    createdAt: today,
    updatedAt: today,
  };
  const result = overviewData(today, {}, [row], []);
  expect(result.now.sleep).toBe(360);
  expect(result.now.hrv).toBeUndefined();
  expect(
    overviewData(
      today,
      { [today]: { revision: 1, data: { sleep: 450 } } },
      [row],
      [],
    ).now.sleep,
  ).toBe(450);
  expect(normalizeWellness({ id: today, readiness: 77 }, today).readiness).toBe(
    77,
  );
  expect(
    normalizeActivity(
      { id: "abc", start_date_local: today, total_elevation_gain: 123 },
      today,
    ).elevation,
  ).toBe(123);
});
it("draws only an available track, normalized to local coordinates", () => {
  expect(shapeRoute([])).toEqual([]);
  expect(
    shapeRoute([
      [3, 7],
      [3, 7],
    ]),
  ).toEqual([]);
  expect(
    shapeRoute([
      [3, 7],
      [3, 8],
    ]),
  ).toEqual([
    [11, 50],
    [169, 50],
  ]);
});
