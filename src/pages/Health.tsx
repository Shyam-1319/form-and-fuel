import { Link, useLocation } from "react-router-dom";
import { useEntries, useData } from "../lib/store";
import { Card, Stat, Chart, fmt, Action, Empty } from "../components/ui";
import { kgToLb, type Entry } from "../lib/domain";

export const healthViews = [
  ["health", "Trends"],
  ["activities", "Activities"],
  ["weight", "Weight"],
  ["water", "Water"],
] as const;
type HealthView = (typeof healthViews)[number][0];
export type HealthEdit = {
  kind: "weight" | "water";
  entry?: Entry<"weight"> | Entry<"water">;
};

export function Health({
  view,
  onEdit,
}: {
  view: HealthView;
  onEdit: (edit: HealthEdit) => void;
}) {
  const { search } = useLocation();
  const { settings, remove, loadMore, hasMore } = useData();
  const wellness = useEntries("wellness"),
    activities = useEntries("activity"),
    weights = useEntries("weight"),
    water = useEntries("water"),
    sessions = useEntries("session");
  const entries = view === "weight" ? weights : water;
  const latest = wellness[0];
  const points = [...wellness].reverse().slice(-14);
  const linked = new Set(
    sessions.map((s) => s.data.activityId).filter(Boolean),
  );
  const count =
    sessions.length + activities.filter((a) => !linked.has(a.id)).length;
  return (
    <section className="home-health" aria-label="Health records">
      <nav aria-label="Health records">
        {healthViews.map(([id, label]) => (
          <Link
            key={id}
            replace
            to={{ search, hash: "#" + id }}
            aria-current={id === view ? "location" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {view === "health" && (
        <>
          <div className="stats-grid">
            <Stat
              label="Sleep duration"
              value={
                latest?.data.sleepSeconds == null
                  ? "—"
                  : fmt(latest.data.sleepSeconds / 3600, 1)
              }
              unit="hrs"
              detail={latest ? `Source date · ${latest.date}` : undefined}
            />
            <Stat
              label="HRV · rMSSD"
              value={fmt(
                latest?.data.hrv.find((h) => h.type === "rMSSD")?.value,
              )}
              unit="ms"
              detail={latest ? `Source date · ${latest.date}` : undefined}
            />
            <Stat
              label="HRV · SDNN"
              value={fmt(
                latest?.data.hrv.find((h) => h.type === "SDNN")?.value,
              )}
              unit="ms"
              detail={latest ? `Source date · ${latest.date}` : undefined}
            />
            <Stat
              label="Recorded workouts"
              value={count || "—"}
              detail="Loaded sessions + unlinked wearable activities"
            />
          </div>
          <div className="two-column">
            <Card>
              <h2>Sleep, over time</h2>
              <Chart
                points={points.map((e) => ({
                  label: e.date.slice(5),
                  value:
                    e.data.sleepSeconds == null
                      ? null
                      : e.data.sleepSeconds / 3600,
                }))}
                label="Recorded sleep"
                unit=" h"
              />
              {latest?.data.sleepScore != null && (
                <p>
                  Source sleep score: {latest.data.sleepScore} · {latest.date}
                </p>
              )}
              <p className="small muted">
                Sleep timing and stages are unavailable when the provider does
                not supply them.
              </p>
            </Card>
            <Card>
              <h2>Heart rate variability</h2>
              {(["rMSSD", "SDNN"] as const).map((type) => (
                <div key={type}>
                  <h3>
                    {type} <small>· ms</small>
                  </h3>
                  <Chart
                    points={points.map((e) => ({
                      label: e.date.slice(5),
                      value:
                        e.data.hrv.find((h) => h.type === type)?.value ?? null,
                    }))}
                    label={`${type} observations`}
                    unit=" ms"
                  />
                </div>
              ))}
              <p className="small muted">
                rMSSD and SDNN are separate measurements, not interchangeable
                scores.
              </p>
            </Card>
            <Card>
              <h2>Steps & daily movement</h2>
              <Chart
                points={points.map((e) => ({
                  label: e.date.slice(5),
                  value: e.data.steps,
                }))}
                label="Recorded steps"
              />
              <p className="small muted">
                A missing count means unknown. A recorded zero remains zero.
              </p>
            </Card>
            <Card>
              <h2>Energy, with context</h2>
              <div className="rhythm-row">
                <span>Workout calories</span>
                <strong>
                  {activities.some((a) => a.data.workoutCalories != null)
                    ? `${fmt(activities.reduce((s, a) => s + (a.data.workoutCalories || 0), 0))} kcal`
                    : "Not recorded"}
                </strong>
              </div>
              <div className="rhythm-row">
                <span>Daily active calories</span>
                <strong>Not supplied</strong>
              </div>
              <div className="rhythm-row">
                <span>Total daily expenditure</span>
                <strong>Not supplied</strong>
              </div>
              <p className="small muted">
                Workout calories above sum the loaded wearable activities.
                Consumed calories are in your food diary. These categories are
                never added together, and wearable estimates never increase your
                nutrition targets.
              </p>
            </Card>
          </div>
        </>
      )}
      {view === "activities" && (
        <Card>
          <div className="section-heading">
            <h2>Wearable activities</h2>
            <span className="pill">Intervals.icu</span>
          </div>
          {activities.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Activity / source time</th>
                    <th>Duration</th>
                    <th>Distance</th>
                    <th>Heart rate</th>
                    <th>Workout kcal</th>
                    <th>Load</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.data.name}</strong>
                        <br />
                        <small>
                          {a.data.type} · {a.data.start}
                          {linked.has(a.id) ? " · linked to diary" : ""}
                        </small>
                      </td>
                      <td>
                        {a.data.seconds == null
                          ? "—"
                          : fmt(a.data.seconds / 60, 1) + " min"}
                      </td>
                      <td>
                        {a.data.metres == null
                          ? "—"
                          : fmt(a.data.metres / 1000, 2) + " km"}
                      </td>
                      <td>
                        {fmt(a.data.averageHR)} avg / {fmt(a.data.maxHR)} max
                        bpm
                      </td>
                      <td>{fmt(a.data.workoutCalories)}</td>
                      <td>{fmt(a.data.trainingLoad, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>
              Connect your own Intervals.icu account in Settings to import
              available records.
            </Empty>
          )}
          {hasMore("activity") && (
            <Action onClick={() => loadMore("activity")}>
              Load earlier activities
            </Action>
          )}
        </Card>
      )}
      {(view === "water" || view === "weight") && (
        <Card>
          <div className="section-heading">
            <h2>{view === "weight" ? "Weight journal" : "Water journal"}</h2>
            <button
              className="button secondary"
              onClick={() => onEdit({ kind: view })}
            >
              + Log {view}
            </button>
          </div>
          {entries.map((e) => (
            <div className="history-row" key={e.id}>
              <span>{e.date}</span>
              <strong>
                {view === "weight"
                  ? `${fmt(settings.units === "metric" ? (e as Entry<"weight">).data.kg : kgToLb((e as Entry<"weight">).data.kg), 1)} ${settings.units === "metric" ? "kg" : "lb"}`
                  : `${fmt((e as Entry<"water">).data.ml / (settings.units === "metric" ? 1 : 29.5735295625), 1)} ${settings.units === "metric" ? "ml" : "US fl oz"}`}
              </strong>
              <button
                className="text-button"
                onClick={() => onEdit({ kind: view, entry: e })}
              >
                Edit
              </button>
              <Action
                className="text-button"
                onClick={async () => {
                  if (confirm(`Delete this ${view} entry?`)) await remove(e.id);
                }}
              >
                Delete
              </Action>
            </div>
          ))}
          {entries.length === 0 && <Empty>No entries yet.</Empty>}
          {hasMore(view) && (
            <Action onClick={() => loadMore(view)}>Load earlier entries</Action>
          )}
        </Card>
      )}
      {view === "health" && (
        <Card>
          <h3>Measurement date and fetch time are different.</h3>
          <p className="muted">
            Latest wellness source date: {latest?.date || "not recorded"}.
            Website fetch: {latest?.data.fetchedAt || "not recorded"}. Fetching
            old source data does not make it fresh. Sync your strap with Zepp
            first; an API fetch cannot force Zepp to upload.
          </p>
          <p className="small muted">
            Home calculates a separate Form &amp; Fuel recovery estimate for
            personal tracking. Your original wearable readings stay unchanged.
          </p>
          {hasMore("wellness") && (
            <Action onClick={() => loadMore("wellness")}>
              Load earlier wellness records
            </Action>
          )}
        </Card>
      )}
    </section>
  );
}
