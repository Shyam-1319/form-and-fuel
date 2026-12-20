import { useEffect, useState } from "react";
import { Activity as Pulse, MapPinOff } from "lucide-react";
import { api } from "../lib/store";
import type { Reading } from "../lib/overview";

const glyphs = [
  "abcdef",
  "bc",
  "abdeg",
  "abcdg",
  "bcfg",
  "acdfg",
  "acdefg",
  "abc",
  "abcdefg",
  "abcdfg",
];
export function Led({ value, unit }: { value?: number; unit: string }) {
  const str = value == null ? "–" : String(Number(value.toFixed(1)));
  return (
    <span
      className="ov-led"
      aria-label={(value == null ? "No reading" : str) + " " + unit}
    >
      <svg
        aria-hidden
        viewBox={"0 0 " + (str.length * 7 - 1) + " 9"}
        style={{ width: (str.length * 7 - 1) / 9 + "em" }}
      >
        {[...str].map((c, i) => {
          const mask = glyphs[Number(c)] ?? (c === "–" ? "g" : "");
          return Array.from({ length: 54 }, (_, j) => {
            const x = j % 6,
              y = Math.floor(j / 6);
            const seg =
              y === 0
                ? "a"
                : y === 4
                  ? "g"
                  : y === 8
                    ? "d"
                    : x === 0
                      ? y < 4
                        ? "f"
                        : "e"
                      : x === 5
                        ? y < 4
                          ? "b"
                          : "c"
                        : "";
            const on =
              c === "."
                ? y >= 7 && x >= 2 && x <= 3
                : (seg && mask.includes(seg)) || (x === 5 && c === "1");
            return (
              <circle
                key={j}
                cx={i * 7 + x + 0.5}
                cy={y + 0.5}
                r=".411"
                fill="currentColor"
                opacity={on ? 1 : 0.065}
              />
            );
          });
        })}
      </svg>
      <b>{unit}</b>
    </span>
  );
}
export function Gauge({ value, avg }: { value?: number; avg?: number }) {
  return (
    <div className="ov-gauge">
      <svg viewBox="0 0 140 140" aria-hidden>
        <defs>
          <linearGradient id="ovgl">
            <stop stopColor="#86ce81" />
            <stop offset="1" stopColor="#e1ff83" />
          </linearGradient>
        </defs>
        <g
          transform="rotate(135 70 70)"
          fill="none"
          strokeWidth="11"
          strokeLinecap="round"
        >
          <circle
            cx="70"
            cy="70"
            r="60"
            pathLength="100"
            stroke="#ffffff22"
            strokeDasharray="75 100"
          />
          {value != null && value > 0 && (
            <circle
              cx="70"
              cy="70"
              r="60"
              pathLength="100"
              stroke="url(#ovgl)"
              strokeDasharray={value * 0.75 + " 100"}
            />
          )}
        </g>
      </svg>
      <div>
        <small>NORMAL</small>
        <strong>{avg == null ? "—" : Number(avg.toFixed(1))}</strong>
      </div>
    </div>
  );
}
export function Track({ id }: { id?: string }) {
  const [route, set] = useState<{ id: string; pts: number[][] }>();
  useEffect(() => {
    let live = true;
    if (id)
      void api<number[][]>("/overview/route?id=" + encodeURIComponent(id))
        .then((pts) => {
          if (live) set({ id, pts });
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [id]);
  const points = route?.id === id ? route?.pts : undefined;
  return points?.length ? (
    <svg
      className="ov-track"
      role="img"
      aria-label="GPS route"
      viewBox="0 0 180 100"
    >
      <defs>
        <linearGradient id="ovrt">
          <stop stopColor="#6350b2" />
          <stop offset=".52" stopColor="#2e94ac" />
          <stop offset="1" stopColor="#7dbe6a" />
        </linearGradient>
      </defs>
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke="url(#ovrt)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {[points[0], points.at(-1)!].map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={i ? 4 : 6}
          fill={i ? "#6350b2" : "#7dbe6a"}
          stroke="white"
          strokeWidth="1.5"
        />
      ))}
    </svg>
  ) : (
    <div className="ov-track">
      <Pulse size={38} strokeWidth={1.4} />
      <span>
        <MapPinOff size={12} /> No GPS track
      </span>
    </div>
  );
}
export function Ring({
  values,
  kcal,
  left,
}: {
  values: number[];
  kcal: number;
  left: number;
}) {
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <div className="ov-ring">
      <svg
        viewBox="0 0 160 160"
        aria-label="Logged calorie split from carbohydrates, protein and fats"
        role="img"
      >
        <circle
          cx="80"
          cy="80"
          r="69"
          fill="none"
          stroke="#e6e2ec"
          strokeWidth="17"
        />
        {total > 0 &&
          values.map((v, i) => {
            const start =
              (values.slice(0, i).reduce((a, b) => a + b, 0) / total) * 100;
            const amount = (v / total) * 100;
            return (
              <circle
                key={i}
                cx="80"
                cy="80"
                r="69"
                fill="none"
                pathLength="100"
                transform="rotate(-90 80 80)"
                stroke={"var(--mac" + i + ")"}
                strokeWidth="17"
                strokeDasharray={Math.max(amount * 0.8, amount - 1) + " 100"}
                strokeDashoffset={-start}
              />
            );
          })}
      </svg>
      <div>
        <strong>{Math.round(kcal).toLocaleString("en-US")}</strong>
        <small>kcal</small>
        <span>
          {left} meal{left === 1 ? "" : "s"} left
        </span>
      </div>
    </div>
  );
}
export function LoadChart({
  readings,
  metric,
  values,
  unit,
}: {
  readings: Reading[];
  metric: "readiness" | "recovery";
  values: (number | undefined)[];
  unit: string;
}) {
  const max = Math.max(...values.map((v) => v ?? 0), 1);
  const today = readings.at(-1)![metric];
  const label = metric === "recovery" ? "Recovery est." : "Readiness";
  const suffix = metric === "recovery" ? "/100" : "%";
  const x = (i: number) => 20 + (340 * i) / (values.length - 1);
  const y = (n: number) => 155 - n * 1.18;
  const width = values.length > 7 ? 7 : 28;
  return (
    <div className="ov-chart">
      <svg
        viewBox="0 0 380 185"
        preserveAspectRatio="none"
        aria-label={"Daily " + unit + " bars and " + label + " out of 100"}
        role="img"
      >
        {[38, 77, 116, 155].map((h) => (
          <path
            key={h}
            d={"M0 " + h + "H380"}
            stroke="#ffffff35"
            strokeDasharray="3 5"
          />
        ))}
        {values.map((v, i) =>
          v == null ? null : (
            <rect
              key={i}
              x={x(i) - width / 2}
              y={155 - Math.max(2, (v / max) * 118)}
              height={Math.max(2, (v / max) * 118)}
              width={width}
              rx={width / 3}
              fill="#ffffff40"
            >
              <title>
                {readings[i].date + " · " + Number(v.toFixed(1)) + " " + unit}
              </title>
            </rect>
          ),
        )}
        {readings.map((day, i) => {
          const date = day.date,
            r = day[metric];
          if (r == null) return null;
          const prev = readings[i - 1]?.[metric],
            m = (x(i - 1) + x(i)) / 2;
          return (
            <g key={date}>
              {prev != null && (
                <path
                  d={[
                    "M",
                    x(i - 1),
                    y(prev),
                    "C",
                    m,
                    y(prev),
                    m,
                    y(r),
                    x(i),
                    y(r),
                  ].join(" ")}
                  stroke="white"
                  fill="none"
                  strokeWidth="3"
                />
              )}
              <circle
                cx={x(i)}
                cy={y(r)}
                r={i === values.length - 1 ? 5 : 2.6}
                fill="white"
              >
                <title>
                  {date +
                    " · " +
                    label +
                    " " +
                    r +
                    suffix +
                    (metric === "recovery" && day.recoveryInputs === 3
                      ? " · Partial"
                      : "")}
                </title>
              </circle>
            </g>
          );
        })}
        {readings.map(({ date }, i) =>
          values.length === 7 || i % 5 === 0 ? (
            <text
              key={date}
              x={x(i)}
              y={178}
              fontSize="12"
              fill="#fff"
              textAnchor="middle"
            >
              {values.length === 7
                ? new Date(date + "T12:00Z").toLocaleDateString("en", {
                    weekday: "short",
                    timeZone: "UTC",
                  })
                : Number(date.slice(-2))}
            </text>
          ) : null,
        )}
      </svg>
      {today != null ? (
        <span
          className="ov-tip"
          style={{ bottom: ((185 - y(today)) / 185) * 100 + "%" }}
        >
          {label} today {today}
          {suffix}
        </span>
      ) : (
        <span className="ov-missing">{label} pending</span>
      )}
    </div>
  );
}
