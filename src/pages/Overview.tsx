import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowDown,
  Droplets,
  ChevronRight,
  Check,
  Circle,
  Flag,
  Footprints,
  HeartPulse,
  Leaf,
  MoonStar,
  Sunrise,
  GlassWater,
} from "lucide-react";
import { Action } from "../components/ui";
import { DailyLog } from "./Today";
import {
  Gauge,
  Led,
  LoadChart,
  Ring,
  Track,
} from "../components/OverviewGraphics";
import {
  CheckIn,
  Decode,
  display,
  Hub,
  RecoveryDetails,
  names,
} from "../components/OverviewDialogs";
import { dayInZone, totals } from "../lib/domain";
import { dayIndex, goal, slots } from "../lib/fueling";
import { useFuelWeek } from "../lib/useFuelWeek";
import { useData, useEntries } from "../lib/store";
import { useOverview } from "../lib/useOverview";
import { delta, overviewData, type Check as DayCheck } from "../lib/overview";
import "../overview.css";
import "../home.css";
type Panel =
  "check" | "goals" | "hrv" | "sleep" | "battery" | "hub" | "recovery";
const fmt = (n: number) => Number(n.toFixed(1));
const roles = ["Coach", "Nutrition", "Recovery"];
const macro = ["carbs", "protein", "fat"] as const;
export function Home() {
  const { demo, settings, save: saveEntry } = useData(),
    base = demo ? "/demo" : "";
  const [clock, tick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  const timeZone = settings.timezone,
    today = dayInZone(clock, timeZone);
  const time = clock.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
  const { week, error: planError } = useFuelWeek(today),
    day = week?.days[dayIndex(today)];
  const { days, ai, save, error, sync, busy } = useOverview(today);
  const [panel, open] = useState<Panel>(),
    [month, setMonth] = useState(false),
    [role, select] = useState("Coach"),
    [q, ask] = useState("");
  const mealHistory = useEntries("meal");
  const meals = mealHistory.filter((m) => m.date === today);
  const recipes = useEntries("recipe");
  const water = useEntries("water")
    .filter((e) => e.date === today)
    .reduce((n, r) => n + r.data.ml, 0);
  const food = totals(meals.flatMap((m) => m.data.foods)),
    target = day ? goal(settings, day.type) : settings.targets;
  const missing = slots.filter(
    (slot) => !meals.some((m) => m.data.category === slot),
  );
  const wellness = useEntries("wellness"),
    activities = useEntries("activity")
      .filter((e) => e.date <= today)
      .sort((a, b) => b.data.start.localeCompare(a.data.start));
  const latest = activities[0],
    a = latest?.data;
  const stats = overviewData(today, days ?? {}, wellness, activities);
  const { now, base: normal, current, series } = stats;
  const check = days?.[today]?.data ?? {};
  const prefs =
    Object.entries(days ?? {})
      .filter(([d, r]) => d <= today && r.data.target != null)
      .sort(([a], [b]) => b.localeCompare(a))[0]?.[1].data ?? {};
  const countdown = prefs.event
    ? Math.round((Date.parse(prefs.event) - Date.parse(today)) / 86400000)
    : undefined;
  const pct =
    current != null && prefs.target
      ? Math.round((current / prefs.target) * 100)
      : undefined;
  const metric = now.readiness == null ? "recovery" : "readiness";
  const estimated = metric === "recovery";
  const value = now[metric];
  const reference = normal[metric];
  const label = estimated ? "Recovery" : "Readiness";
  const low =
    value != null && reference && reference.count > 1 && value < reference.lo;
  const short =
    now.sleep != null &&
    normal.sleep &&
    normal.sleep.count > 1 &&
    now.sleep < normal.sleep.lo;
  const cautious = !!(low || short);
  const diff =
    value != null && reference ? fmt(value - reference.avg) : undefined;
  const relative =
    diff != null && reference?.avg
      ? fmt((diff / reference.avg) * 100)
      : undefined;
  const comparison =
    diff != null && !(short && !low)
      ? (estimated ? "Estimated recovery is " : "Readiness is ") +
        (diff === 0
          ? "at your 14-day average"
          : Math.abs(diff) +
            " points " +
            (diff < 0 ? "below" : "above") +
            " your 14-day average")
      : now.sleep != null && normal.sleep
        ? "Sleep is " +
          delta(now.sleep, normal.sleep, " min") +
          " vs your 14-day average"
        : now.rhr != null && normal.rhr
          ? "Resting HR is " +
            delta(now.rhr, normal.rhr, " bpm") +
            " vs your 14-day average"
          : normal.sleep
            ? "Your 14-day sleep average is " +
              display("sleep", normal.sleep.avg) +
              " and today’s comparison is pending"
            : "Your 14-day comparison needs more readings";
  const readings = series.slice(month ? -31 : -7);
  const field = readings.some((d) => d.load != null)
    ? "load"
    : readings.some((d) => d.km != null)
      ? "km"
      : "minutes";
  const unit = field === "load" ? "pts" : field === "km" ? "km" : "min";
  const bars = stats.week.map((d) => (current == null ? d.minutes : d.km));
  const highest = Math.max(...bars.map((n) => n ?? 0), 1);
  const plan =
    check.session || (!day || day.session === "Flexible" ? "" : day.session);
  const session =
    check.easy && plan && plan !== "Rest" ? "Easy · " + plan : plan;
  const log = base + "/fueling?meal=log";
  const done: { time: string; name: string; manual?: boolean }[] = [
    ...(check.done && session
      ? [{ time: check.time || "", name: session, manual: true }]
      : []),
    ...meals.map((m) => ({
      time: m.data.time,
      name: m.data.title || m.data.category,
    })),
    ...activities
      .filter((e) => e.date === today)
      .map((e) => ({ time: e.data.start.slice(11, 16), name: e.data.name })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const entryRow = (e: (typeof done)[number], i: number) => (
    <div key={i}>
      <time>{e.time || "Done"}</time>
      <span>{e.name}</span>
      {e.manual ? (
        <Action className="ov-check" onClick={() => change({ done: false })}>
          <Check aria-label="Undo session completion" size={18} />
        </Action>
      ) : (
        <Check size={17} />
      )}
    </div>
  );
  const next = day?.meals
    .map((m, i) => ({
      slot: slots[i],
      recipe: recipes.find((r) => r.id === m.recipe)?.data.title,
    }))
    .find((m) => missing.includes(m.slot));
  const showPlan = !!session && !check.done;
  const statsText = [
    now.minutes == null
      ? current == null
        ? activities.length + " activities"
        : display("km", current) + " this week"
      : Math.round(now.minutes) + " min today",
    Math.round(food.protein) + " g protein",
    value == null
      ? display("sleep", now.sleep ?? normal.sleep?.avg) +
        (now.sleep == null && normal.sleep ? " avg" : "")
      : estimated
        ? value + "/100 est."
        : fmt(value) + "% ready",
  ];
  function hub(r: string) {
    select(r);
    open("hub");
  }
  function close() {
    open(undefined);
  }
  function change(data: DayCheck) {
    return save(today, data);
  }
  const date = clock.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  });
  const pace =
    a?.metres && a.seconds
      ? Math.round((a.seconds * 1000) / a.metres)
      : undefined;
  const dailyLog = (
    <DailyLog
      today={today}
      mealHistory={mealHistory}
      meals={meals}
      food={food}
      water={water}
      target={target}
      latest={wellness.find((w) => w.date <= today)}
    />
  );
  if (!days || !day)
    return (
      <div className="fuel-surface ov">
        <p role="status">{error || planError || "Loading your day…"}</p>
        {(error || planError) && (
          <>
            {planError && (
              <p>
                Showing your general nutrition targets until your weekly plan
                loads.
              </p>
            )}
            <button className="button" onClick={() => window.location.reload()}>
              Retry
            </button>
            {dailyLog}
          </>
        )}
      </div>
    );
  return (
    <div className={"fuel-surface ov" + (demo ? " ov-demo" : "")}>
      {(error || sync) && <div role="status">{error || sync}</div>}
      <div className="ov-grid">
        <div className="ov-col ov-left">
          <section className="ov-verdict">
            <div className="ov-date">
              <Sunrise size={16} />
              {date}
              <button
                className="home-jump"
                onClick={() => {
                  const log = document.getElementById("daily-log");
                  log?.focus({ preventScroll: true });
                  log?.scrollIntoView({ block: "start" });
                }}
              >
                Daily log <ArrowDown size={14} />
              </button>
            </div>
            {check.dismissed ? (
              <>
                <h1>Home</h1>
                <Action
                  className="ov-dark"
                  onClick={() => change({ dismissed: false })}
                >
                  Show morning verdict
                </Action>
              </>
            ) : (
              <>
                <h1>
                  {cautious
                    ? "Keep it easy today."
                    : diff == null
                      ? "Check your rhythm."
                      : "Stay with your plan."}
                  <em>
                    {value == null
                      ? label + " pending."
                      : estimated
                        ? "Recovery est. " + value + "/100."
                        : "Readiness is " + fmt(value) + "%."}
                  </em>
                </h1>
                <p>
                  {comparison} —{" "}
                  {cautious
                    ? "ease the pace"
                    : diff == null
                      ? "check in before training"
                      : "keep your planned effort"}{" "}
                  and watch {normal.rhr ? "resting HR" : "sleep"} tomorrow.
                </p>
                <div className="ov-actions">
                  <button className="ov-dark" onClick={() => open("check")}>
                    Quick check-in <ArrowRight size={15} />
                  </button>
                  <Action
                    className="ov-quiet"
                    onClick={() => change({ dismissed: true })}
                  >
                    Dismiss
                  </Action>
                </div>
              </>
            )}
          </section>
          <div className="ov-pair">
            <section className="ov-card ov-volume">
              <h2>Weekly Volume</h2>
              <button className="ov-chip" onClick={() => open("goals")}>
                {pct != null
                  ? pct >= 100
                    ? "Target met"
                    : pct >= ((dayIndex(today) + 1) / 7) * 100
                      ? "On track"
                      : "In progress"
                  : current == null
                    ? "No distance"
                    : "Set target"}
              </button>
              <Led value={current} unit="km" />
              <span className="ov-unit">
                {prefs.target
                  ? "of " +
                    prefs.target +
                    " km · " +
                    (pct == null ? "—" : pct + "%")
                  : "No weekly target"}
              </span>
              <div className="ov-bars">
                {bars.map((n, i) => (
                  <div
                    key={i}
                    title={
                      stats.week[i].date +
                      " · " +
                      (n == null
                        ? "No record"
                        : fmt(n) + (current == null ? " min" : " km"))
                    }
                  >
                    <i
                      style={{
                        height:
                          n == null
                            ? "0"
                            : Math.max(4, (n / highest) * 100) + "%",
                      }}
                      className={i === dayIndex(today) ? "active" : ""}
                    />
                    <span>{"MTWTFSS"[i]}</span>
                  </div>
                ))}
              </div>
              <small>
                {current == null
                  ? "Recorded minutes"
                  : stats.complete && stats.comparable
                    ? delta(current, stats.comparable, " km") + " vs usual"
                    : stats.coverage + " days with distance"}
              </small>
            </section>
            <section className="ov-card ov-latest">
              <h2>Latest Activity</h2>
              <button className="ov-chip" onClick={() => open("goals")}>
                <Flag size={12} />
                {countdown != null && countdown >= 0
                  ? countdown
                    ? countdown + " days to goal"
                    : "Goal day"
                  : "Set goal date"}
              </button>
              <Track id={!demo && a?.metres ? latest.id : undefined} />
              <strong title={a?.name}>{a?.name || "No activity yet"}</strong>
              {a && (
                <>
                  <span className="ov-unit">
                    {a.metres != null
                      ? fmt(a.metres / 1000) + " km"
                      : a.seconds != null
                        ? Math.round(a.seconds / 60) + " min"
                        : "—"}{" "}
                    ·{" "}
                    {pace
                      ? Math.floor(pace / 60) +
                        ":" +
                        String(pace % 60).padStart(2, "0") +
                        "/km"
                      : latest.date.slice(5)}
                  </span>
                  <small>
                    {a.averageHR ?? "—"} bpm · {a.elevation ?? "—"} m elev
                  </small>
                </>
              )}
            </section>
          </div>
          <section className="ov-card ov-team">
            <header>
              <h2>AI Team</h2>
              <span className="ov-chip">{ai ? "3 active" : "AI offline"}</span>
              <button onClick={() => hub("Coach")}>
                Open Hub <ChevronRight size={15} />
              </button>
            </header>
            <div className="ov-roles">
              {[Footprints, Leaf, MoonStar].map((Icon, i) => (
                <button key={i} onClick={() => hub(roles[i])}>
                  <Icon size={21} />
                  <b>{roles[i]}</b>
                  <span>{statsText[i]}</span>
                  <small>Ask →</small>
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                hub(
                  roles.find((r) =>
                    q.toLowerCase().includes(r.toLowerCase()),
                  ) ?? "Coach",
                );
              }}
            >
              <input
                aria-label="Ask the AI Team"
                placeholder="Ask Coach, Nutrition or Recovery..."
                value={q}
                maxLength={500}
                onChange={(e) => ask(e.target.value)}
              />
              <button aria-label="Review question">
                <ArrowRight size={18} />
              </button>
            </form>
          </section>
        </div>
        <div className="ov-col ov-center">
          <section className="ov-card ov-ready">
            <header>
              <h2>
                <HeartPulse size={20} />{" "}
                {estimated ? "Recovery score" : "Readiness"}
              </h2>
              <button onClick={() => open("check")} className="ov-chip">
                {relative != null
                  ? (relative > 0 ? "↗ +" : relative < 0 ? "↘ " : "") +
                    relative +
                    "%"
                  : "Check in"}
              </button>
            </header>
            <button
              className="ov-source"
              aria-label="How is recovery calculated?"
              onClick={() => open("recovery")}
            >
              {estimated
                ? "Form & Fuel estimate · " +
                  (value == null
                    ? "See missing inputs"
                    : stats.recovery.count === 3
                      ? "Partial · 3 of 4 inputs"
                      : "4 of 4 inputs")
                : (check.readiness != null ? "Manual" : "Synced") +
                  " · View recovery estimate"}{" "}
              <ChevronRight size={14} />
            </button>
            <div className="ov-score">
              <div>
                <Led
                  value={value == null ? undefined : Math.round(value)}
                  unit={estimated ? "" : "%"}
                />
                <b>OF 100</b>
                <span>
                  {diff != null
                    ? delta(value, reference, " pts") + " vs 14-day normal"
                    : "No comparison yet"}
                </span>
                <Link className="home-trends" to="#health">
                  Health trends <ArrowDown size={13} />
                </Link>
              </div>
              <Gauge value={value} avg={reference?.avg} />
            </div>
            <div className="ov-pills">
              {(["hrv", "sleep", "battery"] as const).map((k) => (
                <button
                  key={k}
                  aria-label={"Decode " + names[k]}
                  onClick={() => open(k)}
                >
                  <span>
                    {names[k]} <i>?</i>
                  </span>
                  <b>{display(k, now[k])}</b>
                </button>
              ))}
            </div>
          </section>
          <section className="ov-card ov-food">
            <header>
              <h2>Daily Fueling</h2>
              <Link className="ov-chip" to={base + "/fueling?view=week"}>
                {day.type} day
              </Link>
            </header>
            <div className="ov-food-body">
              <div>
                <Ring
                  values={[food.carbs * 4, food.protein * 4, food.fat * 9]}
                  kcal={food.calories}
                  left={missing.length}
                />
                <b>of {target.calories.toLocaleString("en-US")} kcal</b>
              </div>
              <div>
                <div className="ov-bottle">
                  <i
                    style={{
                      height: Math.min(100, (water / target.water) * 100) + "%",
                    }}
                  />
                  <GlassWater size={19} />
                </div>
                <b aria-live="polite">
                  {Number((water / 1000).toFixed(2))}L of {target.water / 1000}L
                </b>
              </div>
            </div>
            <div className="ov-macro">
              {macro.map((k, i) => (
                <div key={k}>
                  <b>{["Carbs", "Protein", "Fats"][i]}</b>
                  <span>
                    {Math.round(food[k])} / {target[k]} g
                  </span>
                  <div>
                    <i
                      style={{
                        width:
                          Math.min(100, (food[k] / (target[k] || 1)) * 100) +
                          "%",
                        background: "var(--mac" + i + ")",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="home-log-actions">
              <Link className="ov-footer" to={log}>
                Log meal or snack <ChevronRight size={17} />
              </Link>
              <Action
                className="home-water"
                onClick={() => saveEntry("water", today, { ml: 250 })}
              >
                <Droplets size={16} />+ 250 ml
              </Action>
            </div>
          </section>
        </div>
        <div className="ov-col ov-right">
          <section className="ov-card ov-load">
            <header>
              <h2>Load vs. Recovery</h2>
              <div>
                {["Week", "Month"].map((t, i) => (
                  <button
                    key={t}
                    aria-pressed={month === !!i}
                    onClick={() => setMonth(!!i)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </header>
            <div className="ov-key">
              <span>
                ▥ {field === "load" ? "Training load" : "Volume"} · {unit}
              </span>
              <span>⌁ {estimated ? "Recovery est." : "Readiness · %"}</span>
            </div>
            <LoadChart
              metric={metric}
              readings={readings}
              values={readings.map((d) => d[field])}
              unit={unit}
            />
            <p>
              {now[field] != null
                ? fmt(now[field]) + " " + unit + " today"
                : "No " + unit + " recorded today"}{" "}
              ·{" "}
              {diff != null
                ? delta(value, reference, " pts") + " vs normal"
                : now.rhr != null
                  ? "RHR " + display("rhr", now.rhr)
                  : label + " pending"}
            </p>
          </section>
          <section className="ov-card ov-rhythm">
            <header>
              <h2>Today’s Rhythm</h2>
              <button
                aria-label="Edit today's plan"
                onClick={() => open("goals")}
              >
                Edit <ChevronRight size={14} />
              </button>
            </header>
            <small>
              {day.type} day · {day.session} plan
            </small>
            <div className="ov-timeline">
              {done.filter((e) => e.time <= time).map(entryRow)}
              <div>
                <b className="ov-now">Now · {time}</b>
              </div>
              <div className="ov-next">
                <div>
                  <small>UP NEXT</small>
                  {showPlan ? (
                    <button className="ov-dark" onClick={() => open("goals")}>
                      {check.time || "Set time"}
                    </button>
                  ) : (
                    <span className="ov-dark">Flexible</span>
                  )}
                </div>
                <div>
                  <strong>
                    {showPlan
                      ? session
                      : next?.recipe ||
                        next?.slot ||
                        missing[0] ||
                        "Flexible session"}
                  </strong>
                  {showPlan ? (
                    (cautious || check.easy) && plan !== "Rest" ? (
                      <Action
                        className="ov-switch"
                        disabled={busy}
                        onClick={() => change({ easy: !check.easy })}
                      >
                        {check.easy ? "Restore session" : "Swap to easy"}
                      </Action>
                    ) : (
                      <small>Planned session</small>
                    )
                  ) : next || missing.length ? (
                    <Link to={log}>Log meal →</Link>
                  ) : (
                    <button onClick={() => open("goals")}>
                      Plan session →
                    </button>
                  )}
                </div>
                {showPlan && (
                  <Action
                    className="ov-check"
                    disabled={busy}
                    onClick={() => change({ done: true })}
                  >
                    <Circle aria-label="Mark session complete" size={22} />
                  </Action>
                )}
              </div>
              {done.filter((e) => e.time > time).map(entryRow)}
            </div>
            <Link className="ov-footer" to={base + "/workouts"}>
              View full training plan <ChevronRight size={17} />
            </Link>
          </section>
        </div>
      </div>
      {dailyLog}
      {(panel === "check" || panel === "goals") && (
        <CheckIn
          goals={panel === "goals"}
          stats={stats}
          days={days}
          prefs={prefs}
          save={save}
          close={close}
        />
      )}
      {panel === "hub" && (
        <Hub
          enabled={ai}
          role={role}
          question={q}
          context={{
            today: now,
            recoveryMethod:
              "Form & Fuel estimate out of 100, separate from reported readiness. Load is Intervals.icu points.",
            yesterdayLoad: series.at(-2)?.load,
            previous14Days: normal,
            logged: food,
            waterMl: water,
            targets: target,
            dayType: day.type,
            planned: session,
            weekKm: current,
          }}
          close={close}
        />
      )}
      {panel === "recovery" && (
        <RecoveryDetails
          stats={stats}
          close={close}
          checkIn={() => open("check")}
        />
      )}
      {panel &&
        panel !== "check" &&
        panel !== "goals" &&
        panel !== "hub" &&
        panel !== "recovery" && (
          <Decode metric={panel} stats={stats} close={close} />
        )}
    </div>
  );
}
