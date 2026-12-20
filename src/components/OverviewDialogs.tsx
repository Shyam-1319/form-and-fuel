import { useState } from "react";
import { Modal, Action } from "./ui";
import { api } from "../lib/store";
import { addDays } from "../lib/domain";
import {
  metrics,
  delta,
  formatSleep,
  type Check,
  type CheckDays,
  type Metric,
  type overviewData,
} from "../lib/overview";
type Stats = ReturnType<typeof overviewData>;
export const names = {
  sleep: "Sleep",
  rhr: "Resting HR",
  hrv: "HRV",
  readiness: "Readiness",
  recovery: "Recovery est.",
  load: "Training load",
  battery: "Battery",
  km: "Distance",
};
const units = {
  sleep: " min",
  hrv: " ms",
  rhr: " bpm",
  readiness: "%",
  recovery: "/100",
  load: " pts",
  battery: "%",
  km: " km",
};
export function display(k: Metric | "km" | "load", n?: number) {
  return n == null
    ? "—"
    : k === "sleep"
      ? formatSleep(n)
      : Number(n.toFixed(1)) + units[k];
}
export function Baseline({ stats }: { stats: Stats }) {
  return (
    <div className="ov-baseline">
      <h3>Your 14-day normal</h3>
      <div>
        <b>Metric</b>
        <b>Average · range</b>
        <b>Today vs avg</b>
      </div>
      {[...metrics, "km" as const].map((k) => {
        const b = k === "km" ? stats.volume : stats.base[k];
        const change =
          k === "km"
            ? delta(
                stats.complete ? stats.current : undefined,
                stats.comparable,
                " km",
              )
            : delta(
                stats.now[k],
                b,
                k === "readiness" || k === "battery" || k === "recovery"
                  ? " pts"
                  : units[k],
              );
        return (
          <div key={k}>
            <span>
              {k === "km" ? "Weekly km" : names[k]}
              <small>
                {b?.count ?? 0}/{k === "km" ? "2 weeks" : "14 days"}
              </small>
            </span>
            <span>
              {b ? display(k, b.avg) : "—"}
              {b && b.count >= 2 && (
                <small>
                  {display(k, b.lo)} –{" "}
                  {display(
                    k,
                    k === "readiness" || k === "battery" || k === "recovery"
                      ? Math.min(100, b.hi)
                      : b.hi,
                  )}
                </small>
              )}
            </span>
            <span>
              {change}
              <small>
                {display(k, k === "km" ? stats.current : stats.now[k])}
              </small>
            </span>
          </div>
        );
      })}
      {stats.duration && (
        <p>
          Weekly recorded time · {stats.duration.avg.toFixed(1)} min average{" "}
          {stats.duration.count === 2 &&
            "(" +
              stats.duration.lo.toFixed(1) +
              "–" +
              stats.duration.hi.toFixed(1) +
              " min)"}
          . Activities can overlap.
        </p>
      )}
      <p>
        Previous 14 complete days. Range is one standard deviation either side
        of your average. Missing readings are skipped. Weekly distance needs
        seven known days per week. Its change compares the same weekdays so far.
      </p>
    </div>
  );
}
export function CheckIn({
  goals,
  stats,
  days,
  prefs,
  save,
  close,
}: {
  stats: Stats;
  goals: boolean;
  days: CheckDays;
  prefs: Check;
  save: (date: string, data: Check) => Promise<void>;
  close: () => void;
}) {
  const today = stats.now.date;
  const [date, setDate] = useState(today),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const row = days[date]?.data ?? {},
    reading = stats.series.find((d) => d.date === date);
  return (
    <div className="ov-drawer">
      <Modal title="Quick check-in" onClose={close}>
        <label>
          Day
          <input
            type="date"
            min={addDays(today, -30)}
            max={today}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setError("");
            }}
          />
        </label>
        <p>
          Fill just the gaps. Entered values override your sync for that day.
          Clear a field to use the synced value again.
        </p>
        <form
          key={date}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!reading || saving) return;
            const f = new FormData(e.currentTarget);
            const num = (k: string) =>
              f.get(k) ? Number(f.get(k)) : undefined;
            const sleep =
              num("hours") == null && num("minutes") == null
                ? undefined
                : (num("hours") ?? 0) * 60 + (num("minutes") ?? 0);
            const session = String(f.get("session") ?? "").trim() || undefined;
            setSaving(true);
            try {
              await save(date, {
                sleep,
                readiness: num("readiness"),
                load: num("load"),
                battery: num("battery"),
                hrv: num("hrv"),
                rhr: num("rhr"),
                km: num("km"),
                ...(date === today
                  ? {
                      session,
                      time: String(f.get("time") || "") || undefined,
                      target: num("target") ?? 0,
                      event: String(f.get("event") || "") || null,
                      ...(session !== row.session
                        ? { done: false, easy: false }
                        : {}),
                    }
                  : {}),
              });
              close();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="ov-fields">
            {(
              ["readiness", "battery", "hrv", "rhr", "km", "load"] as const
            ).map((k) => (
              <label key={k}>
                {names[k]} ({units[k].trim()})
                <input
                  type="number"
                  step="any"
                  name={k}
                  defaultValue={row[k]}
                  min={0}
                  placeholder={
                    reading?.[k] == null
                      ? "—"
                      : String(Number(reading[k].toFixed(1)))
                  }
                  max={k === "readiness" || k === "battery" ? 100 : undefined}
                />
              </label>
            ))}
            <label>
              Sleep (h / min)
              <span className="ov-split">
                <input
                  type="number"
                  name="hours"
                  aria-label="Sleep hours"
                  min="0"
                  max="24"
                  defaultValue={
                    row.sleep == null ? "" : Math.floor(row.sleep / 60)
                  }
                  placeholder={
                    reading?.sleep
                      ? String(Math.floor(Math.round(reading.sleep) / 60))
                      : "h"
                  }
                />
                <input
                  aria-label="Sleep minutes"
                  type="number"
                  name="minutes"
                  min="0"
                  max="59"
                  defaultValue={row.sleep == null ? "" : row.sleep % 60}
                  placeholder={
                    reading?.sleep
                      ? String(Math.round(reading.sleep) % 60)
                      : "min"
                  }
                />
              </span>
            </label>
          </div>
          <small>
            Training load is the day’s total in Intervals.icu points. Use 0 for
            a confirmed rest day. It affects the next morning’s estimate.
          </small>
          {today === date && (
            <details open={goals || !!row.session}>
              <summary>Session & goals</summary>
              <p>
                Session changes apply to today’s timeline only. Your training
                plan stays intact.
              </p>
              <div className="ov-fields">
                <label>
                  Today’s session
                  <input
                    name="session"
                    maxLength={70}
                    defaultValue={row.session}
                    placeholder="Use weekly plan"
                  />
                </label>
                <label>
                  Start time
                  <input name="time" type="time" defaultValue={row.time} />
                </label>
                <label>
                  Weekly km target
                  <input
                    type="number"
                    name="target"
                    min="0"
                    step="any"
                    defaultValue={prefs.target || ""}
                  />
                </label>
                <label>
                  Goal date
                  <input
                    type="date"
                    name="event"
                    defaultValue={prefs.event ?? ""}
                  />
                </label>
              </div>
            </details>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="button" disabled={!reading || saving}>
            Save check-in
          </button>
        </form>
        <Baseline stats={stats} />
        <p>
          HRV uses rMSSD. Enter distance as the whole day’s total, including 0
          on a confirmed rest day.
        </p>
      </Modal>
    </div>
  );
}
export function RecoveryDetails({
  stats,
  close,
  checkIn,
}: {
  stats: Stats;
  close: () => void;
  checkIn: () => void;
}) {
  const { score, parts, count } = stats.recovery;
  const recent = stats.series
    .slice(0, -1)
    .reverse()
    .find((d) => d.recovery != null);
  return (
    <Modal title="Recovery score" onClose={close}>
      <div className="ov-recovery-summary">
        <strong>{score == null ? "Pending" : score + "/100"}</strong>
        <span>
          Form &amp; Fuel estimate
          <br />
          {count} of 4 inputs {score != null && count < 4 ? "· Partial" : ""}
        </span>
      </div>
      {score == null && (
        <p>
          At least three inputs need a reading and three previous days of
          history each.{" "}
          {recent &&
            "Last estimate on " +
              recent.date +
              " was " +
              recent.recovery +
              "/100."}
        </p>
      )}
      {stats.now.readiness != null && (
        <p>
          Your reported readiness of {stats.now.readiness}% takes priority on
          Overview. This estimate is calculated separately.
        </p>
      )}
      <div className="ov-baseline">
        <div>
          <b>Input</b>
          <b>Reading · 14-day avg</b>
          <b>Points</b>
        </div>
        {parts.map(({ key, value, reference, points, weight }) => (
          <div key={key}>
            <span>
              {key === "load" ? "Prior load" : names[key]}
              <small>{weight}% weight</small>
            </span>
            <span>
              {display(key, value)} · {display(key, reference?.avg)}
              <small>{reference?.count ?? 0}/14 days</small>
            </span>
            <span>
              {points != null
                ? Math.round(points) + "/100"
                : value == null
                  ? "Missing"
                  : "Learning"}
            </span>
          </div>
        ))}
      </div>
      <p>
        Higher HRV and longer sleep raise the estimate. Higher resting heart
        rate and a heavier training load yesterday lower it. Each comparison
        uses your 14 days before that reading.
      </p>
      <details>
        <summary>How the score works</summary>
        <p>
          Each input starts at 70 points at your average and moves 20 points per
          standard deviation, within 0–100. To limit swings, the scale is at
          least 10% of your average or one unit, whichever is larger. We combine
          the unrounded points using the weights above and round once. Missing
          inputs are excluded and the remaining weights are scaled
          proportionally.
        </p>
        <p>
          Load sums recorded Intervals.icu points. A day without activities or
          with an unscored activity has unknown load unless you enter a total.
          You can log a confirmed rest day as zero.
        </p>
      </details>
      <small>
        This is a personal trend estimate for training, separate from Zepp
        BioCharge. It cannot determine whether exercise is safe.
      </small>
      <button className="button" onClick={checkIn}>
        Review check-in
      </button>
    </Modal>
  );
}
export function Decode({
  metric,
  stats,
  close,
}: {
  metric: "hrv" | "sleep" | "battery";
  stats: Stats;
  close: () => void;
}) {
  const text = {
    hrv: "HRV measures how the time between beats varies. Compare overnight rMSSD from the same device. If it looks unusual, check how you feel before adding intensity.",
    sleep:
      "Sleep is time asleep overnight. If you slept less than usual, keep the plan flexible and leave time for sleep tonight.",
    battery:
      "Battery is your device’s energy estimate. It is separate from readiness. If it’s low for you, try an easier session and reassess.",
  };
  return (
    <Modal title={names[metric] + " · Decode & improve"} onClose={close}>
      <p>Today · {display(metric, stats.now[metric])}</p>
      <p>{text[metric]}</p>
      <Baseline stats={stats} />
      <small>
        Educational coaching only. For medical advice, consult a clinician.
      </small>
    </Modal>
  );
}
export function Hub({
  enabled,
  role,
  question,
  context,
  close,
}: {
  enabled: boolean;
  role: string;
  question: string;
  context: object;
  close: () => void;
}) {
  const [name, select] = useState(role),
    [q, set] = useState(question),
    [answer, reply] = useState("");
  return (
    <Modal title="AI Team" onClose={close}>
      <label>
        Ask
        <select
          value={name}
          onChange={(e) => {
            select(e.target.value);
            reply("");
          }}
        >
          {["Coach", "Nutrition", "Recovery"].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <textarea
        aria-label="Your question"
        maxLength={500}
        value={q}
        placeholder="What should I adjust today?"
        onChange={(e) => {
          set(e.target.value);
          reply("");
        }}
      />
      {enabled ? (
        <>
          <p>
            Ask Groq sends your question, role and the summary below, including
            wellness data, to Groq. Educational guidance only.
          </p>
          <details>
            <summary>Review data before sending</summary>
            <pre>{JSON.stringify(context, null, 2)}</pre>
          </details>
          <Action
            disabled={!q.trim()}
            onClick={async () => {
              const r = await api<{ answer: string }>("/ai", {
                method: "POST",
                body: JSON.stringify({
                  kind: "overview",
                  consent: true,
                  requestId: crypto.randomUUID(),
                  description: JSON.stringify({
                    role: name,
                    question: q,
                    ...context,
                  }),
                }),
              });
              reply(r.answer);
            }}
          >
            Ask Groq
          </Action>
          <p aria-live="polite">{answer}</p>
        </>
      ) : (
        <p>AI is unavailable here. No data has been sent.</p>
      )}
    </Modal>
  );
}
