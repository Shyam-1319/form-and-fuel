import { Link, useLocation } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import { Health, healthViews, type HealthEdit } from "./Health";
import {
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Footprints,
  HeartPulse,
  Scale,
  Utensils,
  ArrowUp,
} from "lucide-react";
import { useData, useEntries } from "../lib/store";
import {
  addDays,
  dayInZone,
  totals,
  kgToLb,
  lbToKg,
  type Entry,
  type Settings,
} from "../lib/domain";
import { Chart, fmt, Field, Action, Modal } from "../components/ui";
import { BodyMap } from "../components/BodyMap";
import { MetricHistory, type HistoryMetric } from "../components/MetricHistory";

type DailyLogProps = {
  today: string;
  mealHistory: Entry<"meal">[];
  meals: Entry<"meal">[];
  food: ReturnType<typeof totals>;
  water: number;
  target: Settings["targets"];
  latest?: Entry<"wellness">;
};

export function DailyLog({
  today,
  mealHistory,
  meals,
  food,
  water,
  target,
  latest,
}: DailyLogProps) {
  const { settings, demo } = useData();
  const base = demo ? "/demo" : "";
  const [historyMetric, setHistoryMetric] = useState<HistoryMetric | null>(
    null,
  );
  const [edit, setEdit] = useState<HealthEdit | null>(null);
  const { hash, key, search } = useLocation();
  const view = healthViews.find(([id]) => hash === "#" + id)?.[0];
  const vitals = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!view) return;
    const frame = requestAnimationFrame(() => {
      vitals.current?.scrollIntoView({ block: "start" });
      if (!document.activeElement?.closest("#health-panel"))
        vitals.current?.querySelector("a")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [view, key]);
  const lastWeight = useEntries("weight").find((e) => e.date <= today);
  const metric = settings.units === "metric";
  const points = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    const logged = mealHistory.filter((e) => e.date === date);
    return {
      label: new Date(date + "T12:00:00").toLocaleDateString(undefined, {
        weekday: "short",
      }),
      value: logged.length
        ? totals(logged.flatMap((e) => e.data.foods)).calories
        : null,
    };
  });
  const difference = food.calories - target.calories;
  const histories: [HistoryMetric, string, string][] = [
    [
      "calories",
      "Calories consumed",
      meals.length ? fmt(food.calories) + " kcal" : "—",
    ],
    ["protein", "Protein", meals.length ? fmt(food.protein, 1) + " g" : "—"],
    ["water", "Water", water ? fmt(water / 1000, 2) + " L" : "—"],
    [
      "sleep",
      "Sleep",
      latest?.data.sleepSeconds != null
        ? fmt(latest.data.sleepSeconds / 3600, 1) + " hrs"
        : "—",
    ],
  ];
  return (
    <section
      className="home-log"
      id="daily-log"
      tabIndex={-1}
      aria-labelledby="daily-log-heading"
    >
      <header className="home-log-heading">
        <h2 id="daily-log-heading">Daily log</h2>
        <button
          onClick={() => {
            document
              .querySelector<HTMLButtonElement>(".home-jump")
              ?.focus({ preventScroll: true });
            window.scrollTo(0, 0);
          }}
        >
          Back to top <ArrowUp size={15} />
        </button>
      </header>
      <div className="home-vitals ov-card" ref={vitals}>
        <div>
          <h3>
            <Link
              replace
              to={{ search, hash: view ? "" : "#health" }}
              aria-expanded={!!view}
              aria-controls="health-panel"
            >
              Health &amp; recovery{" "}
              {view ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </Link>
          </h3>
          <small>Wearable · {latest?.date || "No reading"}</small>
        </div>
        <div>
          <span>
            <Footprints size={15} /> Steps
          </span>
          <strong>{fmt(latest?.data.steps)}</strong>
        </div>
        <div>
          <span>
            <HeartPulse size={15} /> Resting heart rate
          </span>
          <strong>
            {fmt(latest?.data.restingHR)} <small>bpm</small>
          </strong>
        </div>
        <div>
          <span>
            <Scale size={15} /> Latest weight
          </span>
          <strong>
            {lastWeight
              ? fmt(metric ? lastWeight.data.kg : kgToLb(lastWeight.data.kg), 1)
              : "—"}{" "}
            <small>{metric ? "kg" : "lb"}</small>
          </strong>
        </div>
        <button
          className="home-weight"
          onClick={() => setEdit({ kind: "weight" })}
        >
          Log weight <ChevronRight size={15} />
        </button>
      </div>
      <div id="health-panel" hidden={!view}>
        {view && <Health view={view} onEdit={setEdit} />}
      </div>
      <div className="home-details">
        <section className="ov-card home-week">
          <header>
            <h2>Nutrition, this week</h2>
            <Link aria-label="View progress" to={base + "/progress"}>
              Progress <ArrowUpRight size={15} />
            </Link>
          </header>
          <p>
            {meals.length
              ? fmt(Math.abs(difference)) +
                " kcal " +
                (difference > 0 ? "above target" : "remaining") +
                " · " +
                fmt(target.calories) +
                " target"
              : "No meals logged today"}
          </p>
          <Chart
            points={points}
            label="Daily consumed calories"
            unit=" kcal"
            target={target.calories}
          />
          <div className="home-fiber">
            <span>Fiber today</span>
            <progress
              value={food.fiber}
              max={target.fiber || 1}
              aria-label="Fiber target progress"
            />
            <b>
              {fmt(food.fiber, 1)} / {fmt(target.fiber, 1)} g
            </b>
          </div>
          <h3>Metric history</h3>
          <div className="home-history">
            {histories.map(([k, label, value]) => (
              <button
                key={k}
                aria-label={"View " + label.toLowerCase() + " history"}
                onClick={() => setHistoryMetric(k)}
              >
                <span>
                  {k === "calories" ? "Calories" : label}
                  <ArrowUpRight size={14} />
                </span>
                <strong>{value}</strong>
              </button>
            ))}
          </div>
        </section>
        <section className="ov-card home-meals">
          <header>
            <h2>
              Today’s meals <small>{meals.length}</small>
            </h2>
            <Link to={base + "/fueling?view=history"}>
              Food history <ArrowUpRight size={15} />
            </Link>
          </header>
          <div className="home-meal-list">
            {meals.length === 0 && <p>Log a meal to see it here.</p>}
            {[...meals]
              .sort((a, b) => a.data.time.localeCompare(b.data.time))
              .map(({ id, data }) => {
                const sum = totals(data.foods);
                return (
                  <Link
                    className="home-meal"
                    to={base + "/fueling?edit=" + id}
                    key={id}
                  >
                    <span>
                      <Utensils size={16} />
                    </span>
                    <div>
                      <small>
                        {data.category} · {data.time}
                      </small>
                      <strong>{data.title}</strong>
                      <small>
                        {fmt(sum.protein, 1)} g protein · {data.foods.length}{" "}
                        {data.foods.length === 1 ? "item" : "items"}
                      </small>
                    </div>
                    <b>{fmt(sum.calories)} kcal</b>
                    <ChevronRight size={15} />
                  </Link>
                );
              })}
          </div>
          <footer>
            <Link to={base + "/fueling"}>
              Fueling <ArrowUpRight size={15} />
            </Link>
            <Link className="home-add" to={base + "/fueling?meal=log"}>
              + Add a meal
            </Link>
          </footer>
        </section>
        <BodyMap />
      </div>
      {edit && <LogEditor {...edit} onClose={() => setEdit(null)} />}
      {historyMetric && (
        <MetricHistory
          metric={historyMetric}
          onClose={() => setHistoryMetric(null)}
        />
      )}
    </section>
  );
}
export function LogEditor({
  kind,
  entry,
  onClose,
}: {
  kind: "weight" | "water";
  entry?: Entry<"weight"> | Entry<"water">;
  onClose: () => void;
}) {
  const { settings, save } = useData();
  const imperial = settings.units === "imperial";
  const initial = entry
    ? entry.kind === "weight"
      ? imperial
        ? kgToLb((entry as Entry<"weight">).data.kg)
        : (entry as Entry<"weight">).data.kg
      : (entry as Entry<"water">).data.ml / (imperial ? 29.5735295625 : 1)
    : "";
  const [amount, setAmount] = useState(String(initial));
  const [date, setDate] = useState(
    entry?.date || dayInZone(new Date(), settings.timezone),
  );
  const unit =
    kind === "weight" ? (imperial ? "lb" : "kg") : imperial ? "US fl oz" : "ml";
  return (
    <Modal title={`Log ${kind}`} onClose={onClose}>
      <div className="form-grid">
        <Field label="Date">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label={`Amount (${unit})`}>
          <input
            type="number"
            min="0.1"
            step="0.1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
      </div>
      <Action
        disabled={!Number(amount)}
        onClick={async () => {
          if (kind === "weight")
            await save(
              "weight",
              date,
              {
                kg: imperial ? lbToKg(Number(amount)) : Number(amount),
                notes:
                  entry?.kind === "weight"
                    ? (entry as Entry<"weight">).data.notes
                    : "",
              },
              entry?.id,
            );
          else
            await save(
              "water",
              date,
              { ml: Number(amount) * (imperial ? 29.5735295625 : 1) },
              entry?.id,
            );
          onClose();
        }}
      >
        Save {kind}
      </Action>
    </Modal>
  );
}
