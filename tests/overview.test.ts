import { it, expect } from "vitest";
import {
  estimateRecovery,
  type Reading,
  overviewData,
  normal,
  shapeRoute,
  type CheckDays,
} from "../src/lib/overview";
import { addDays } from "../src/lib/domain";
import { normalizeWellness, normalizeActivity } from "../server/intervals";
const today = "2026-12-20";
function typical(): Reading[] {
  return Array.from({ length: 16 }, (_, i) => ({
    date: addDays(today, i - 15),
    hrv: 50,
    rhr: 60,
    sleep: 400,
    load: 100,
  }));
}
it("scores every input against its own preceding window and ignores same-day exercise", () => {
  const history = typical();
  const score = () => estimateRecovery(history, 15);
  expect(score()).toMatchObject({ score: 70, count: 4 });
  history[15].load = 5000;
  history[0].hrv = 250;
  expect(score().score).toBe(70);
  history[14].load = 110;
  expect(score().score).toBe(67);
  expect(score().parts.at(-1)?.reference).toMatchObject({
    avg: 100,
    count: 14,
  });
  history[15].hrv = 45;
  expect(score().score).toBe(61);
  history[15].sleep = 360;
  expect(score().score).toBe(55);
  history[15].rhr = 66;
  expect(score().score).toBe(50);
  Object.assign(history[15], { hrv: 1000, sleep: 1000, rhr: 1 });
  history[14].load = 0;
  expect(score().score).toBe(100);
  Object.assign(history[15], { hrv: 1, sleep: 1, rhr: 200 });
  history[14].load = 1000;
  expect(score().score).toBe(0);
});
it("requires three observations per baseline, excludes missing inputs, and skips sparse days", () => {
  const history = typical();
  history[14].load = undefined;
  expect(estimateRecovery(history, 15)).toMatchObject({ score: 70, count: 3 });
  history[15].rhr = undefined;
  expect(estimateRecovery(history, 15)).toMatchObject({
    score: undefined,
    count: 2,
  });
  expect(estimateRecovery(history, 2).score).toBeUndefined();
  expect(estimateRecovery(history, 3)).toMatchObject({ score: 70, count: 3 });
  expect(estimateRecovery(history, 4)).toMatchObject({ score: 70, count: 4 });
});
it("keeps independent device and calculated histories with no look-ahead across the month", () => {
  const days: CheckDays = {};
  for (let i = 0; i <= 45; i++)
    days[addDays(today, -i)] = {
      revision: 1,
      data: { hrv: 50, sleep: 400, rhr: 60, load: 100, readiness: 90 },
    };
  days[today].data.hrv = 45;
  const result = overviewData(today, days, [], []);
  expect(result.series).toHaveLength(31);
  expect(result.series[0].recovery).toBe(70);
  expect(result.now).toMatchObject({
    recovery: 64,
    readiness: 90,
    recoveryInputs: 4,
  });
  expect(result.base.readiness?.avg).toBe(90);
  expect(result.base.recovery).toMatchObject({ count: 14, avg: 70 });
  expect(days[today].data).not.toHaveProperty("recovery");
});
it("sums training load across activities and never assumes missing activity is a rest day", () => {
  const date = addDays(today, -1);
  function activity(load?: number) {
    return {
      id: "1",
      date,
      kind: "activity" as const,
      createdAt: date,
      updatedAt: date,
      data: normalizeActivity(
        { id: "abc", start_date_local: date, icu_training_load: load },
        date,
      ),
    };
  }
  const load = (rows: ReturnType<typeof activity>[]) =>
    overviewData(today, {}, [], rows).recovery.parts.at(-1)?.value;
  expect(load([activity(15), activity(30)])).toBe(45);
  expect(load([activity(0)])).toBe(0);
  expect(load([activity(20), activity()])).toBeUndefined();
  expect(load([])).toBeUndefined();
});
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
