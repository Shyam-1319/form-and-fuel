import { useEffect, useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Mic,
  Utensils,
  Salad,
  LayoutDashboard,
  Plus,
  Dumbbell,
  ChartNoAxesCombined,
  Droplet,
  Pencil,
  Camera,
} from "lucide-react";
import { useData, useEntries, api } from "../lib/store";
import {
  dayInZone,
  scaleFoods,
  addDays,
  totals,
  nutrients,
  dayTypes,
  aisles,
  mealSchema,
  type Meal,
  type Food,
} from "../lib/domain";
import {
  goal,
  dayIndex,
  serving,
  balance,
  groceries,
  slots,
  sessions,
  type Recipe,
  type Week,
} from "../lib/fueling";
import { recipeMeal } from "../lib/meals";
import { useFuelWeek } from "../lib/useFuelWeek";
import { Modal, Action, Field, fmt } from "../components/ui";
import { RecipeImport } from "../components/RecipeImport";
import { FoodEditor, FoodHistory } from "./Food";
import plate from "../assets/fuel-plate.svg";
import "../fueling.css";
const colors = ["#9564d4", "#20a99f", "#efa532"],
  names = ["Protein", "Carbs", "Fat"],
  tints = ["var(--lav)", "var(--mint)", "var(--peach)"];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const tabs = [
  "This Week’s Meals",
  "7-Day Plan",
  "Grocery List",
  "Import Reels",
];
const macros = ["protein", "carbs", "fat"] as const;
type Amounts = ReturnType<typeof totals>;
const digits = [
  "0e111111111111110e",
  "040c0404040404040e",
  "0e110101020408101f",
  "1e0101010e0101011e",
  "02060a12121f020202",
  "1f1010101e0101011e",
  "0e1010101e1111110e",
  "1f0101020204040808",
  "0e1111110e1111110e",
  "0e1111110f0101010e",
];
function Led({ n }: { n: number }) {
  const s = String(Math.round(n));
  return (
    <svg
      className="dotnum"
      role="img"
      aria-label={s}
      viewBox={"0 0 " + s.length * 6 + " 9"}
      height="21"
      width={s.length * 14}
      fill="currentColor"
    >
      {[...s].map((d, i) =>
        Array.from({ length: 45 }, (_, a) => {
          const y = Math.floor(a / 5),
            x = a % 5;
          return parseInt(digits[+d].slice(y * 2, y * 2 + 2), 16) &
            (16 >> x) ? (
            <circle
              key={i + "-" + a}
              cx={6 * i + x + 0.5}
              cy={y + 0.5}
              r=".38"
            />
          ) : null;
        }),
      )}
    </svg>
  );
}
function Plate({ ratios }: { ratios?: number[] }) {
  return (
    <div className="plate">
      <img src={plate} alt="" />
      {ratios && (
        <svg viewBox="0 0 260 260" aria-hidden>
          {ratios.map((v, i) =>
            [0.22, 1].map((o) => (
              <circle
                key={i + "-" + o}
                transform={"rotate(" + (-88 + 120 * i) + " 130 130)"}
                cx="130"
                cy="130"
                r="122"
                fill="none"
                stroke={colors[i]}
                opacity={o}
                strokeLinecap="round"
                strokeWidth="7"
                pathLength="360"
                strokeDasharray={(o === 1 ? 115 * v : 115) + " 360"}
              />
            )),
          )}
        </svg>
      )}
    </div>
  );
}
const energy = (n: number) => <span className="num">{fmt(n)} kcal</span>;
const metrics = (x: Amounts) => (
  <span className="metrics">
    {fmt(x.protein)}P · {fmt(x.carbs)}C · {fmt(x.fat)}F
  </span>
);
const timeIn = (zone: string) =>
  new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zone,
    hourCycle: "h23",
  });
type Draft = { date: string; meal: Meal; requestId: string };
type Speech = {
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Speech;
  webkitSpeechRecognition?: new () => Speech;
};

export function Fueling() {
  const { settings, demo, save, hasMore, loadMore, entries } = useData(),
    base = demo ? "/demo" : "";
  const today = dayInZone(new Date(), settings.timezone);
  const [date, setDate] = useState(today),
    [tab, setTab] = useState(0),
    [historyRevision, setHistoryRevision] = useState(0),
    [notice, setNotice] = useState(""),
    [draft, setDraft] = useState<Draft>(),
    [detail, setDetail] = useState<Recipe>(),
    [text, setText] = useState(""),
    [question, setQuestion] = useState<string>(),
    [answer, setAnswer] = useState(""),
    [consent, setConsent] = useState(false),
    [method, setMethod] = useState<"Voice" | "Typed" | "Quick">("Typed"),
    [listener, setListener] = useState<Speech>(),
    [pending, setPending] = useState(false);
  const { week, monday, error, busy, update } = useFuelWeek(date);
  const [params, setParams] = useSearchParams();
  const inHistory =
    params.get("view") === "history" || params.get("from") === "history";
  const weekly = params.get("view") === "week";
  const view = inHistory ? "History" : weekly ? "Week" : "Day";
  const suffix = inHistory
    ? "&view=history" + (params.has("recipes") ? "&recipes=1" : "")
    : weekly
      ? "&view=week"
      : "";
  const logUrl = base + "/fueling?meal=log" + suffix;
  const editor = ["meal", "edit", "copy", "recipe"].some((key) =>
    params.has(key),
  ) && (
    <FoodEditor
      key={params.toString()}
      initialDate={inHistory ? today : date}
      onSaved={(savedDate) => {
        setDate(savedDate);
        if (inHistory) setHistoryRevision((n) => n + 1);
      }}
    />
  );
  const recipes = useEntries("recipe"),
    meals = useEntries("meal"),
    water = useEntries("water");
  const dates = weekdays.map((_, i) => addDays(monday, i));
  const dayMeals = (d: string) =>
    meals
      .filter((m) => m.date === d)
      .sort((a, b) => a.data.time.localeCompare(b.data.time));
  const rows = dayMeals(date),
    sum = totals(rows.flatMap((e) => e.data.foods)),
    ml = water
      .filter((e) => e.date === date)
      .reduce((n, e) => n + e.data.ml, 0);
  useEffect(() => () => listener?.abort(), [listener]);
  const [pageError, setPageError] = useState("");
  useEffect(() => {
    let active = true;
    const kind = (["meal", "water", "recipe"] as const).find(
      (k) =>
        hasMore(k) &&
        (k === "recipe" ||
          (k === "meal" &&
            !!(params.get("edit") || params.get("copy")) &&
            !entries.some(
              (e) =>
                e.kind === "meal" &&
                e.id === (params.get("edit") || params.get("copy")),
            )) ||
          !entries.some((e) => e.kind === k && e.date < monday)),
    );
    if (kind && !pageError)
      void loadMore(kind).catch((e) => {
        if (active) setPageError(e.message);
      });
    return () => {
      active = false;
    };
  }, [entries, monday, pageError, hasMore, loadMore, params]);
  const title = (
    <div className="fuel-title">
      <h1>Fueling</h1>
      <Link className="log-meal" to={logUrl} aria-haspopup="dialog">
        <Plus size={17} /> Log meal
      </Link>
    </div>
  );
  const views = (
    <div className="switch" role="group" aria-label="Fueling view">
      {["Day", "Week", "History"].map((name, i) => (
        <button
          key={name}
          className={view === name ? "active" : ""}
          aria-pressed={view === name}
          onClick={() => {
            if (name === view) return;
            listener?.abort();
            if (i < 2) setTab(i);
            setParams(i === 0 ? {} : { view: name.toLowerCase() });
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
  const shortcuts = (
    <nav className="fuel-mobile-nav" aria-label="Fueling shortcuts">
      <Link to={base || "/"}>
        <LayoutDashboard />
        Home
      </Link>
      <Link
        to={base + "/fueling"}
        aria-current="page"
        onClick={() => window.scrollTo(0, 0)}
      >
        <Salad />
        Fueling
      </Link>
      <Link to={base + "/workouts"}>
        <Dumbbell />
        Workouts
      </Link>
      <Link to={base + "/progress"}>
        <ChartNoAxesCombined />
        Progress
      </Link>
    </nav>
  );
  if (inHistory)
    return (
      <>
        {editor}
        <div className="fuel-surface">
          <div className="fuel">
            <header className="between">
              {title}
              {views}
            </header>
            {shortcuts}
          </div>
          <div className="fuel-history">
            <FoodHistory revision={historyRevision} />
          </div>
        </div>
      </>
    );
  if (error || pageError)
    return (
      <>
        {editor}
        <p role="alert" className="error">
          {error || pageError} Reload to retry.
        </p>
      </>
    );
  if (!week)
    return (
      <>
        {editor}
        <div className="loading-screen">Loading Fueling…</div>
      </>
    );
  const idx = dayIndex(date),
    day = week.days[idx],
    type = day.type,
    t = goal(settings, type),
    pct = Math.round((100 * sum.calories) / t.calories);
  const remaining = Object.fromEntries(
    nutrients.map((k) => [k, Math.max(0, t[k] - sum[k])]),
  ) as Amounts;
  const missing = slots.filter(
      (slot) => !rows.some((m) => m.data.category === slot),
    ),
    next = missing[0] ?? "Snack",
    parts = Math.max(1, missing.length);
  const chosen = day.meals.find((_, i) => slots[i] === next),
    planned = recipes.find((r) => r.id === chosen?.recipe);
  const cue =
    planned && chosen
      ? serving(planned, chosen.servings)
      : (Object.fromEntries(
          nutrients.map((k) => [k, remaining[k] / parts]),
        ) as Amounts);
  const ratios = macros.map((k) => Math.min(1, sum[k] / (t[k] || 1))),
    h = ml / t.water,
    angle = Math.min(1, h) * Math.PI * 2;
  const grocery = groceries(week, recipes);
  async function run(fn: () => Promise<unknown>) {
    if (pending || busy) return;
    setPending(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  function revise(fn: (w: Week) => void) {
    void run(() => update(fn));
  }
  function choose(d: string) {
    if (!busy && !pending && d) setDate(d);
  }
  function preview(meal: Meal, d = date) {
    setDetail(undefined);
    setDraft({ meal, date: d, requestId: crypto.randomUUID() });
  }
  function logRecipe(
    r: Recipe,
    servings = 1,
    d = date,
    category: Meal["category"] = r.data.category || next,
  ) {
    try {
      preview(
        {
          ...recipeMeal(r.data, servings),
          method: "Quick",
          category,
          time: timeIn(settings.timezone),
        },
        d,
      );
    } catch {
      setNotice("This portion exceeds the meal limits. Try a smaller serving.");
    }
  }
  function manual(title = text) {
    preview({
      title: title.slice(0, 160),
      category: next,
      time: timeIn(settings.timezone),
      method,
      source: "manual",
      assumptions: "",
      notes: "",
      foods: [
        {
          name: title.slice(0, 160),
          quantity: 1,
          unit: "serving",
          ...totals([]),
        },
      ],
    });
  }
  function ask(q: string) {
    setQuestion(q);
    setAnswer("");
  }
  async function estimate() {
    if (!text.trim()) throw Error("Describe your meal first.");
    if (!consent && !demo) throw Error("Check the Groq consent box first.");
    const result = demo
      ? {
          foods: [
            {
              name: "Simulated meal",
              quantity: 1,
              unit: "serving",
              calories: 415,
              protein: 23,
              carbs: 56,
              fat: 11,
              fiber: 6,
            },
          ],
          assumptions: "Fictional demo estimate.",
          uncertainty: "No data sent.",
        }
      : await api<{ foods: Food[]; assumptions: string; uncertainty: string }>(
          "/ai",
          {
            method: "POST",
            body: JSON.stringify({
              kind: "meal",
              description: text,
              requestId: crypto.randomUUID(),
              consent,
            }),
          },
        );
    preview({
      title: text.trim().slice(0, 160),
      category: next,
      time: timeIn(settings.timezone),
      method,
      source: "ai",
      notes: "",
      foods: result.foods,
      assumptions: (result.assumptions + " " + result.uncertainty).slice(
        0,
        2000,
      ),
    });
  }
  function voice() {
    if (listener) {
      listener.abort();
      return;
    }
    const w = window as SpeechWindow,
      SpeechAPI = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechAPI) {
      setNotice("Use your keyboard microphone to dictate in the meal field.");
      return;
    }
    const s = new SpeechAPI();
    s.onresult = (e) => {
      setText(e.results[0][0].transcript);
      setMethod("Voice");
    };
    s.onerror = () => setNotice("Could not hear you. Try keyboard dictation.");
    s.onend = () => setListener(undefined);
    try {
      s.start();
      setListener(s);
    } catch {
      setNotice("Voice entry is unavailable. Try keyboard dictation.");
    }
  }
  const fav = recipes.filter((r) => r.data.favourite).slice(0, 3);
  const quick = (
    <div className="quick">
      {[0, 1, 2].map((i) => (
        <button
          key={i}
          className="fsecondary"
          onClick={() => {
            if (fav[i]) logRecipe(fav[i]);
            else {
              setText(["Whey & Banana", "Yogurt Bowl", "Matcha"][i]);
              setMethod("Quick");
              document.getElementById("meal-entry")?.focus();
            }
          }}
        >
          +{" "}
          {fav[i]?.data.title ?? ["Whey & Banana", "Yogurt Bowl", "Matcha"][i]}
        </button>
      ))}
    </div>
  );
  return (
    <>
      {editor}
      <div className="fuel fuel-surface">
        <header className="between">
          <div>
            {title}
            <p className="tagline">
              {
                {
                  Rest: "Rest day · refuel and recover",
                  Tempo: "Tempo day · fuel speed, keep protein high",
                  "Long Run": "Long run · fuel for endurance",
                }[type]
              }
            </p>
          </div>
          <div className="flex tools">
            <div className="switch">
              {dayTypes.map((k) => (
                <button
                  key={k}
                  disabled={busy || pending}
                  className={k === type ? "active" : ""}
                  aria-pressed={type === k}
                  onClick={() =>
                    revise((w) => {
                      w.days[idx].type = k;
                      if (day.meals.length) balance(w, recipes, settings, idx);
                    })
                  }
                >
                  {k}
                  <small>{energy(goal(settings, k).calories)}</small>
                </button>
              ))}
            </div>
            {views}
            <Link className="glass flex pill-link" to={base + "/targets"}>
              <Pencil size={14} /> Edit targets
            </Link>
          </div>
        </header>
        <div className="between wrap receipt">
          <div className="flex">
            <button
              className="round glass"
              aria-label="Previous"
              onClick={() => choose(addDays(date, weekly ? -7 : -1))}
            >
              <ChevronLeft size={16} />
            </button>
            <input
              aria-label="Fueling date"
              className="date-field"
              type="date"
              value={date}
              onChange={(e) => choose(e.target.value)}
            />
            <button
              className="round glass"
              aria-label="Next"
              onClick={() => choose(addDays(date, weekly ? 7 : 1))}
            >
              <ChevronRight size={16} />
            </button>
            {date !== today && (
              <button onClick={() => choose(today)}>Today</button>
            )}
          </div>
          <small className="flex">
            {demo ? (
              "Demo · temporary"
            ) : busy || pending ? (
              "Working…"
            ) : (
              <>
                <i className="status live" />
                Private journal
              </>
            )}
          </small>
        </div>
        {notice && (
          <div className="error between" role="alert">
            {notice}
            <button onClick={() => setNotice("")}>Dismiss</button>
          </div>
        )}
        {weekly && (
          <section className="glass fcard receipt">
            <h2>Week of {monday}</h2>
            <div className="week">
              {dates.map((d, i) => (
                <button
                  key={d}
                  className={d === date ? "active" : "fsecondary"}
                  onClick={() => choose(d)}
                >
                  {weekdays[i]} {d.slice(-2)}
                  {energy(
                    totals(dayMeals(d).flatMap((e) => e.data.foods)).calories,
                  )}
                  <span>{week.days[i].type}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        <div className="frow">
          <section className="glass fcard">
            <div className="between wrap">
              <div className="num">
                <span className="fhero">{fmt(sum.calories)}</span>
                <span className="goal">/ {energy(t.calories)}</span>
              </div>
              <span className="fpill balance">
                {energy(Math.abs(sum.calories - t.calories))}{" "}
                {sum.calories > t.calories ? "above" : "left"} · {pct}% fueled
              </span>
            </div>
            <div className="between wrap">
              <small>
                Daily plate · fiber {fmt(sum.fiber, 1)} / {fmt(t.fiber, 1)} g
              </small>
              <span className="fpill fsecondary">
                Next · {next} ~{energy(cue.calories)}
              </span>
            </div>
            <div className="plateGrid">
              <Plate ratios={ratios} />
              <div className="macros">
                {macros.map((k, i) => (
                  <div
                    key={k}
                    className="fmacro"
                    style={
                      {
                        "--tint": tints[i],
                        "--hue": colors[i],
                      } as CSSProperties
                    }
                  >
                    <div className="between">
                      <strong>{names[i]}</strong>
                      <span className="num">
                        {fmt(sum[k], 1)}{" "}
                        <span className="muted">/ {fmt(t[k], 1)} g</span>
                      </span>
                    </div>
                    <div className="ftrack">
                      <div style={{ width: ratios[i] * 100 + "%" }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="plum fcard">
            <div className="between wrap">
              <h2 className="flex">
                <i className="status glow" />
                AI Nutritionist
              </h2>
              <span className="fpill ghost">{pct}% fueled</span>
              <button className="tiny" onClick={() => ask("")}>
                Ask →
              </button>
            </div>
            <div>
              <small>
                {planned ? "Planned next" : "Remaining macros · even split"}
              </small>
              <p className="cue">
                <Led n={cue.carbs} /> g carbs and <Led n={cue.protein} /> g
                protein
                <br />
                for {planned?.data.title || next.toLowerCase()}.
              </p>
            </div>
            <div className="quick">
              {["Pre-run", "Post-run"].map((x) => (
                <button
                  key={x}
                  className="ghost"
                  onClick={() =>
                    ask(x + " fueling ideas for my remaining targets?")
                  }
                >
                  {x}
                </button>
              ))}
            </div>
            <div className="composer">
              <label htmlFor="meal-entry">
                Tell your nutritionist what you ate…
              </label>
              {quick}
              <div className="fuel-entry">
                <input
                  id="meal-entry"
                  placeholder={listener ? "Listening…" : "Describe your meal…"}
                  value={text}
                  maxLength={2000}
                  onChange={(e) => {
                    setText(e.target.value);
                    setMethod("Typed");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void run(estimate);
                  }}
                />
                <button
                  className="round lime"
                  aria-label={listener ? "Stop voice entry" : "Voice entry"}
                  aria-pressed={!!listener}
                  onClick={voice}
                >
                  <Mic size={17} />
                </button>
                <button
                  className="round lime"
                  aria-label="Estimate meal"
                  disabled={pending || !text.trim()}
                  onClick={() => void run(estimate)}
                >
                  <ArrowRight size={17} />
                </button>
              </div>
              {!demo && (
                <label className="flex small">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  Send meal text, preferences and allergies to Groq for
                  estimates
                </label>
              )}
              <div className="between">
                <Link
                  className="flex small"
                  style={{ color: "white" }}
                  to={base + "/fueling?meal=photo" + suffix}
                  aria-haspopup="dialog"
                >
                  <Camera size={16} /> Photo or camera
                </Link>
                <button className="ghost tiny" onClick={() => manual()}>
                  Enter macros
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="frow second">
          <section className="fcard ocean">
            <div className="between">
              <h2>Hydration</h2>
              <Droplet size={18} />
            </div>
            <small>
              Of {fmt(t.water / 1000, 2)} L · {type}
            </small>
            <div className="water">
              <svg viewBox="0 0 120 120" aria-hidden>
                <circle
                  cx="60"
                  cy="60"
                  r="53"
                  stroke="#ffffff38"
                  strokeWidth="5"
                  fill="none"
                />
                <circle
                  transform="rotate(-90 60 60)"
                  cx="60"
                  cy="60"
                  r="53"
                  pathLength="100"
                  stroke="#d5fff6"
                  strokeWidth="5"
                  fill="none"
                  strokeDasharray={Math.min(100, h * 100) + " 100"}
                />
                <circle
                  cx={60 + 53 * Math.sin(angle)}
                  cy={60 - 53 * Math.cos(angle)}
                  r="4"
                  fill="#e6ffa3"
                />
              </svg>
              <div className="waterText">
                <Led n={h * 100} />%<br />
                <small>{fmt(ml / 1000, 2)} L in</small>
              </div>
            </div>
            <div className="quick">
              {[250, 500].map((n) => (
                <button
                  className="ghost"
                  disabled={pending || busy}
                  key={n}
                  onClick={() => void run(() => save("water", date, { ml: n }))}
                >
                  +{n} ml
                </button>
              ))}
              <button
                className="ghost"
                aria-pressed={day.electrolytes}
                disabled={busy || pending}
                onClick={() =>
                  revise((w) => {
                    w.days[idx].electrolytes = !day.electrolytes;
                  })
                }
              >
                Electrolytes{day.electrolytes ? " ✓" : ""}
              </button>
            </div>
          </section>
          <section className="glass fcard">
            <div className="between wrap">
              <h2>{date === today ? "Today’s meals" : date + " meals"}</h2>
              {quick}
            </div>
            <div className="mealScroll">
              {rows.length ? (
                rows.map((x) => (
                  <div className="fmeal flex" key={x.id}>
                    <span className="round">
                      <Utensils size={15} />
                    </span>
                    <div className="grow">
                      <Link
                        className="ellipsis"
                        to={base + "/fueling?edit=" + x.id + suffix}
                      >
                        {x.data.title}
                      </Link>
                      <small>
                        {x.data.time} · {x.data.method || x.data.category}
                        {x.data.source === "ai" ? " · est." : ""}
                      </small>
                    </div>
                    {energy(totals(x.data.foods).calories)}
                    {metrics(totals(x.data.foods))}
                  </div>
                ))
              ) : (
                <div className="fempty">
                  <p>No meals logged for this day.</p>
                  <Link className="fsecondary" to={logUrl}>
                    + Log a meal
                  </Link>
                </div>
              )}
            </div>
            <div className="between fsummary">
              <div className="metric-row">
                Left for {next.toLowerCase()} · {energy(remaining.calories)}{" "}
                {metrics(remaining)}
              </div>
              <button
                className="lime tiny"
                onClick={() =>
                  planned && chosen
                    ? logRecipe(planned, chosen.servings)
                    : ask("Suggest a meal for my remaining macros.")
                }
              >
                {planned ? "+ " + planned.data.title : "Meal idea →"}
              </button>
            </div>
          </section>
        </div>
        <section className="glass fcard">
          <div className="between wrap">
            <div>
              <h2>Weekly meal prep</h2>
              <small>
                {recipes.length} recipes · {grocery.length} ingredients
              </small>
            </div>
            <div className="tabs">
              {tabs.map((x, i) => (
                <button
                  key={x}
                  aria-pressed={tab === i}
                  className={tab === i ? "active" : ""}
                  onClick={() => setTab(i)}
                >
                  {i + 1}. {x}
                </button>
              ))}
            </div>
          </div>
          {tab === 0 && (
            <>
              <div className="between wrap">
                <Link
                  className="small"
                  to={base + "/fueling?view=history&recipes=1"}
                  onClick={() => window.scrollTo(0, 0)}
                >
                  Manage recipes →
                </Link>
                <div className="actions">
                  <Link
                    className="fsecondary"
                    to={base + "/fueling?meal=recipe" + suffix}
                  >
                    + Add recipe
                  </Link>
                  <button
                    className="tiny moss"
                    disabled={busy || !recipes.length}
                    onClick={() =>
                      revise((w) => {
                        balance(w, recipes, settings);
                        setTab(1);
                      })
                    }
                  >
                    Plan this week
                  </button>
                </div>
              </div>
              {recipes.length ? (
                <div className="recipes">
                  {recipes.map((r) => {
                    const info = r.data.prepInfo,
                      amount = serving(r);
                    return (
                      <article className="recipe" key={r.id}>
                        <div className="dish">
                          <span
                            className={
                              "badge fpill " + (info?.platform || "Manual")
                            }
                          >
                            {info?.platform ||
                              (r.data.favourite ? "Favourite" : "Home")}
                          </span>
                          <Plate />
                        </div>
                        {info && (
                          <small>
                            {info.creator} · {info.prep} min · {info.best}
                          </small>
                        )}
                        <h3>{r.data.title}</h3>
                        <div style={{ marginTop: "auto" }}>
                          <span className="fhero">{fmt(amount.calories)}</span>{" "}
                          kcal
                        </div>
                        {metrics(amount)}
                        <div className="between">
                          <button className="tiny" onClick={() => setDetail(r)}>
                            View steps →
                          </button>
                          <button
                            className="fsecondary"
                            onClick={() => logRecipe(r)}
                          >
                            + Log
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="fempty">
                  <Salad />
                  <h3>Start your recipe collection</h3>
                  <p>
                    Save a meal as a recipe or import a caption to build your
                    weekly plan.
                  </p>
                </div>
              )}
            </>
          )}
          {tab === 1 && (
            <>
              <div className="between wrap">
                <small>
                  Week of {monday} · adjust training days and portions
                </small>
                <Action
                  className="tiny moss"
                  disabled={busy || !recipes.length}
                  onClick={() => update((w) => balance(w, recipes, settings))}
                >
                  Rebalance plan
                </Action>
              </div>
              <div className="days">
                {week.days.map((x, i) => {
                  const amounts = totals(
                    x.meals.flatMap((m) => {
                      const r = recipes.find((r) => r.id === m.recipe);
                      return r
                        ? scaleFoods(r.data.foods, m.servings / r.data.servings)
                        : [];
                    }),
                  );
                  return (
                    <div
                      className="day"
                      key={dates[i]}
                      style={
                        {
                          "--accent": colors[dayTypes.indexOf(x.type)],
                        } as CSSProperties
                      }
                    >
                      <h3>
                        {weekdays[i]} {dates[i].slice(-2)}
                      </h3>
                      <select
                        aria-label={weekdays[i] + " day type"}
                        value={x.type}
                        disabled={busy}
                        onChange={(e) => {
                          const v = e.target.value as typeof x.type;
                          revise((w) => {
                            w.days[i].type = v;
                            if (x.meals.length)
                              balance(w, recipes, settings, i);
                          });
                        }}
                      >
                        {dayTypes.map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                      <select
                        aria-label={weekdays[i] + " session"}
                        value={x.session}
                        disabled={busy}
                        onChange={(e) => {
                          const v = e.target.value as typeof x.session;
                          revise((w) => {
                            w.days[i].session = v;
                          });
                        }}
                      >
                        {sessions.map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                      {x.meals.map((m, j) => {
                        const r = recipes.find((r) => r.id === m.recipe);
                        return (
                          <div key={j}>
                            <small>{slots[j]}</small>
                            <select
                              disabled={busy}
                              aria-label={
                                weekdays[i] + " " + slots[j] + " recipe"
                              }
                              value={m.recipe}
                              onChange={(e) => {
                                const id = e.target.value;
                                revise((w) => {
                                  w.days[i].meals[j].recipe = id;
                                });
                              }}
                            >
                              {!r && (
                                <option value={m.recipe}>Missing recipe</option>
                              )}
                              {recipes.map((z) => (
                                <option key={z.id} value={z.id}>
                                  {z.data.title}
                                </option>
                              ))}
                            </select>
                            <div className="between wrap">
                              <select
                                style={{ width: "auto" }}
                                aria-label={
                                  weekdays[i] + " " + slots[j] + " servings"
                                }
                                value={m.servings}
                                disabled={busy}
                                onChange={(e) => {
                                  const n = Number(e.target.value);
                                  revise((w) => {
                                    w.days[i].meals[j].servings = n;
                                  });
                                }}
                              >
                                {Array.from({ length: 12 }, (_, k) => (
                                  <option value={(k + 1) / 4} key={k}>
                                    {(k + 1) / 4}×
                                  </option>
                                ))}
                              </select>
                              {r && (
                                <button
                                  className="tiny fsecondary"
                                  onClick={() =>
                                    logRecipe(r, m.servings, dates[i], slots[j])
                                  }
                                >
                                  + Log
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <div className="dayTotal">
                        <b>{energy(amounts.calories)}</b>
                        <br />
                        <small>
                          of {fmt(goal(settings, x.type).calories)} kcal
                        </small>
                        <p>
                          {fmt(amounts.protein)}P · {fmt(amounts.carbs)}C ·{" "}
                          {fmt(amounts.fat)}F
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <small>
                {recipes.length
                  ? "Rebalance estimates portions using your current recipes and targets. Adjust portions before logging."
                  : "Save a recipe to start planning."}
              </small>
            </>
          )}
          {tab === 2 && (
            <>
              <div className="between">
                <h3>Weekly grocery list</h3>
                <small>
                  {
                    grocery.filter((item) => week.checked.includes(item.key))
                      .length
                  }{" "}
                  / {grocery.length} checked
                </small>
              </div>
              <div className="aisles">
                {aisles.map((a, i) => (
                  <div
                    key={a}
                    className="aisle"
                    style={{ background: [...tints, "var(--blush)"][i] }}
                  >
                    <h3>{a}</h3>
                    {grocery.some((x) => x.aisle === a) ? (
                      grocery
                        .filter((x) => x.aisle === a)
                        .map((x) => (
                          <label key={x.key}>
                            <input
                              type="checkbox"
                              disabled={busy}
                              checked={week.checked.includes(x.key)}
                              onChange={() =>
                                revise((w) => {
                                  w.checked = grocery
                                    .filter((g) =>
                                      g.key === x.key
                                        ? !w.checked.includes(x.key)
                                        : w.checked.includes(g.key),
                                    )
                                    .map((g) => g.key);
                                })
                              }
                            />
                            {x.name} · {fmt(x.quantity, 2)} {x.unit}
                          </label>
                        ))
                    ) : (
                      <small>No items planned</small>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 3 && (
            <RecipeImport
              onSaved={async (list) => {
                await update((w) =>
                  balance(w, [...list, ...recipes], settings),
                );
                setTab(1);
              }}
            />
          )}
        </section>
        <footer className="between wrap">
          <small>Wearable calories never change your targets.</small>
          <Link to={(base || "/") + "#water"}>Manage water logs →</Link>
        </footer>
        {shortcuts}
      </div>
      {detail && (
        <Modal title={detail.data.title} onClose={() => setDetail(undefined)}>
          <p>{detail.data.servings} serving(s) per batch</p>
          <ul>
            {(detail.data.prepInfo?.ingredients ?? detail.data.foods).map(
              (f, i) => (
                <li key={i}>
                  {f.name} · {f.quantity} {f.unit}
                </li>
              ),
            )}
          </ul>
          <p style={{ whiteSpace: "pre-line" }}>
            {detail.data.prepInfo?.steps ||
              detail.data.notes ||
              "No steps saved."}
          </p>
          <p>{detail.data.assumptions}</p>
          {detail.data.prepInfo?.source && (
            <p>
              <a
                rel="noopener noreferrer"
                target="_blank"
                href={detail.data.prepInfo.source}
              >
                Original recipe ↗
              </a>
            </p>
          )}
          <button className="button" onClick={() => logRecipe(detail)}>
            Log one serving
          </button>
        </Modal>
      )}
      {draft && (
        <Review
          key={draft.requestId}
          draft={draft}
          close={() => setDraft(undefined)}
          done={() => {
            setDate(draft.date);
            setDraft(undefined);
            setText("");
            setMethod("Typed");
          }}
        />
      )}
      {question !== undefined && (
        <Modal
          title="Ask your nutritionist"
          onClose={() => setQuestion(undefined)}
        >
          <Field label="Fueling question">
            <textarea
              maxLength={1200}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </Field>
          <p className="small muted">
            {demo
              ? "Fictional demo only."
              : "Send your question, targets, logged totals, preferences and allergies to Groq."}
          </p>
          <Action
            disabled={!question.trim()}
            onClick={async () => {
              if (demo) {
                setAnswer(
                  "Demo only. Your meal plan shows suggested portions and daily totals.",
                );
                return;
              }
              const result = await api<{ answer: string }>("/ai", {
                method: "POST",
                body: JSON.stringify({
                  requestId: crypto.randomUUID(),
                  kind: "fuel",
                  consent: true,
                  description: JSON.stringify({
                    question,
                    targets: t,
                    logged: sum,
                    dayType: type,
                  }),
                }),
              });
              setAnswer(result.answer);
            }}
          >
            {demo ? "Preview answer" : "Ask Groq"}
          </Action>
          <p role="status">{answer}</p>
        </Modal>
      )}
    </>
  );
}
function Review({
  draft,
  close,
  done,
}: {
  draft: Draft;
  close: () => void;
  done: () => void;
}) {
  const { save } = useData(),
    [value, setValue] = useState(draft.meal),
    s = totals(value.foods);
  return (
    <Modal
      title={value.source === "ai" ? "Review estimate" : "Log a meal"}
      onClose={close}
    >
      <p>
        {draft.date} · {energy(s.calories)} · {metrics(s)}
      </p>
      <Field label="Meal name">
        <input
          maxLength={160}
          value={value.title}
          onChange={(e) => setValue({ ...value, title: e.target.value })}
        />
      </Field>
      <div className="form-grid">
        <Field label="Category">
          <select
            value={value.category}
            onChange={(e) =>
              setValue({
                ...value,
                category: e.target.value as Meal["category"],
              })
            }
          >
            {[...slots, "Snack"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Meal time">
          <input
            type="time"
            value={value.time}
            onChange={(e) => setValue({ ...value, time: e.target.value })}
          />
        </Field>
      </div>
      {value.foods.map((f, i) => (
        <div key={i}>
          {value.source !== "manual" && (
            <p>
              {f.name} · {f.quantity} {f.unit}
            </p>
          )}
          <div className="form-grid">
            {nutrients.map((k) => (
              <Field
                key={k}
                label={k === "calories" ? "Calories (kcal)" : k + " (g)"}
              >
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={f[k]}
                  onChange={(e) =>
                    setValue({
                      ...value,
                      foods: value.foods.map((a, j) =>
                        j === i ? { ...a, [k]: Number(e.target.value) } : a,
                      ),
                    })
                  }
                />
              </Field>
            ))}
          </div>
        </div>
      ))}
      <p className="small muted">{value.assumptions}</p>
      <Action
        disabled={!value.title.trim() || !value.time}
        onClick={async () => {
          await save(
            "meal",
            draft.date,
            mealSchema.parse({
              ...value,
              foods:
                value.source === "manual"
                  ? [{ ...value.foods[0], name: value.title }]
                  : value.foods,
            }),
            undefined,
            draft.requestId,
          );
          done();
        }}
      >
        Save meal
      </Action>
    </Modal>
  );
}
