import { useState } from "react";
import { useData, useEntries } from "../lib/store";
import {
  exerciseProgress,
  progressExercises,
  loadLabel,
} from "../lib/workouts";
import { kgToLb } from "../lib/domain";
import { Action, Card, Empty, Field, fmt } from "./ui";

export function ExerciseProgress() {
  const sessions = useEntries("session");
  const { settings, hasMore, loadMore } = useData();
  const [selected, setSelected] = useState("");
  const choices = progressExercises(sessions);
  const choice = choices.find(([key]) => key === selected) || choices[0];
  const points = choice
    ? exerciseProgress(sessions, choice[1].name, choice[1].mode)
    : [];
  const latest = points.at(-1),
    previous = points.at(-2);
  const loaded = points.filter((p) => p.topKg !== null);
  const plateMode = latest?.topPlates != null;
  const bestPlates = points
    .filter((p) => p.topPlates != null)
    .sort(
      (a, b) => b.topPlates! - a.topPlates! || b.plateReps! - a.plateReps!,
    )[0];
  const best = [...loaded].sort(
    (a, b) => b.topKg! - a.topKg! || b.topReps! - a.topReps!,
  )[0];
  const unit = settings.units === "imperial" ? "lb" : "kg";
  const weight = (kg: number) =>
    settings.units === "imperial" ? kgToLb(kg) : kg;
  const display = (kg: number) => `${fmt(weight(kg), 1)} ${unit}`;
  const displayPlates = (count: number) =>
    `${count} ${count === 1 ? "plate" : "plates"}`;
  const delta = plateMode
    ? previous?.topPlates != null
      ? latest.topPlates! - previous.topPlates
      : null
    : latest?.topKg != null && previous?.topKg != null
      ? latest.topKg - previous.topKg
      : null;
  return (
    <>
      <Card>
        <h2>Exercise progress</h2>
        <Field label="Exercise to track">
          <select
            value={choice?.[0] || ""}
            onChange={(e) => setSelected(e.target.value)}
            disabled={!choices.length}
          >
            {!choices.length && (
              <option value="">No completed exercises yet</option>
            )}
            {choices.map(([key, e]) => (
              <option key={key} value={key}>
                {e.name} · {e.mode === "strength" ? "Strength" : "Bodyweight"}
              </option>
            ))}
          </select>
        </Field>
        {latest ? (
          <>
            <div className="exercise-progress-stats">
              <div>
                <span>
                  {plateMode ? "Best plate set" : "Best recorded set"}
                </span>
                <strong>
                  {plateMode
                    ? `${displayPlates(bestPlates.topPlates!)} × ${bestPlates.plateReps} reps`
                    : best
                      ? `${display(best.topKg!)} × ${best.topReps} reps`
                      : `${Math.max(...points.flatMap((p) => p.sets.map((s) => s.reps!)))} reps`}
                </strong>
                <small>
                  {plateMode
                    ? bestPlates.date
                    : best
                      ? best.date
                      : "Most reps in one set"}
                </small>
              </div>
              <div>
                <span>Latest session</span>
                <strong>{latest.reps} total reps</strong>
                <small>
                  {latest.date} · {latest.sets.length} completed sets
                </small>
              </div>
              <div>
                <span>
                  {plateMode ? "Plate count" : "Top weight"} vs previous session
                </span>
                <strong>
                  {delta === null
                    ? plateMode
                      ? "Not enough plate data"
                      : "Not enough weight data"
                    : `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${plateMode ? displayPlates(Math.abs(delta)) : display(Math.abs(delta))}`}
                </strong>
                <small>
                  {previous
                    ? `Compared with ${previous.date}`
                    : "Log another session to compare"}
                </small>
              </div>
            </div>
            <p className="small muted">
              {plateMode
                ? "Plate comparisons use the highest count, then reps. Compare sets on the same equipment with the same plate sizes."
                : "Best set uses the heaviest recorded external weight, then reps at that weight."}
            </p>
          </>
        ) : (
          <Empty>
            Log completed reps in a workout to see your progress here.
          </Empty>
        )}
        <p className="small muted">
          Based on loaded sessions. Skipped exercises, skipped sets and sets
          without completed reps are excluded. Unrecorded weights remain
          unknown.
        </p>
      </Card>
      {!!points.length && (
        <Card>
          <h2>Weights & reps over time</h2>
          <div className="table-wrap">
            <table aria-label="Exercise progress history">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Completed sets</th>
                  <th>Total reps</th>
                  <th>External volume ({unit}·reps)</th>
                </tr>
              </thead>
              <tbody>
                {[...points].reverse().map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.date}
                      <br />
                      <small>{p.title}</small>
                    </td>
                    <td>
                      {p.sets.map((s, i) => (
                        <div key={i}>
                          {s.kg === null && s.plates == null
                            ? "Weight not recorded"
                            : loadLabel(s, unit === "lb")}{" "}
                          × {s.reps} reps
                        </div>
                      ))}
                    </td>
                    <td>{p.reps}</td>
                    <td>
                      {p.volume === null ? "—" : fmt(weight(p.volume), 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">
            External volume sums recorded weight × reps for strength sets only.
            Plate counts, bodyweight and missing weights are excluded.
          </p>
        </Card>
      )}
      {hasMore("session") && (
        <Action onClick={() => loadMore("session")}>
          Load earlier sessions for progress
        </Action>
      )}
    </>
  );
}
