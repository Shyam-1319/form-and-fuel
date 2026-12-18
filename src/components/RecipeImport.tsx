import { useState } from "react";
import { api, useData } from "../lib/store";
import {
  recipeSchema,
  dayInZone,
  type DataByKind,
  type Food,
} from "../lib/domain";
import { type Recipe } from "../lib/fueling";
import { Action, Modal, fmt } from "./ui";

type Source = {
  url: string;
  caption: string;
  creator: string;
  platform: "IG" | "TikTok";
};
type Info = NonNullable<DataByKind["recipe"]["prepInfo"]>;
type Result = Omit<Info, "source" | "platform"> &
  Omit<Food, "quantity" | "unit" | "name"> & {
    index: number;
    title: string;
    assumptions: string;
  };
function sources(text: string): Source[] {
  const urls = text.trim().split(/\s+/).filter(Boolean);
  if (!urls.length || urls.length > 6) throw Error("Choose one to six links.");
  const rows = urls.map((raw) => {
    const u = new URL(raw);
    if (
      u.protocol !== "https:" ||
      u.port ||
      u.username ||
      u.password ||
      !/(^|\.)(instagram\.com|tiktok\.com)$/.test(u.hostname) ||
      u.pathname === "/"
    )
      throw Error("Use full HTTPS Instagram or TikTok post links.");
    const platform: Source["platform"] = u.hostname.endsWith("instagram.com")
      ? "IG"
      : "TikTok";
    return {
      url: u.origin + u.pathname,
      platform,
      caption: "",
      creator: u.pathname.match(/^\/(@[^/]+)\//)?.[1] || "",
    };
  });
  if (new Set(rows.map((x) => x.url)).size !== rows.length)
    throw Error("Remove duplicate links.");
  return rows;
}
export function RecipeImport({
  onSaved,
}: {
  onSaved: (rows: Recipe[]) => Promise<void>;
}) {
  const { demo, settings, save, entries } = useData();
  const [text, setText] = useState(""),
    [rows, setRows] = useState<Source[]>([]),
    [review, setReview] = useState<{ id: string; data: Recipe["data"] }[]>([]),
    [saving, setSaving] = useState(false),
    [notice, setNotice] = useState("");
  async function prepare() {
    const links = sources(text);
    if (
      links.some((l) =>
        entries.some(
          (e) =>
            e.kind === "recipe" &&
            (e.data as Recipe["data"]).prepInfo?.source === l.url,
        ),
      )
    )
      throw Error("A link is already in your saved recipes.");
    setNotice("");
    const next = await Promise.all(
      links.map(async (l) => {
        if (
          !demo &&
          /^https:\/\/(www\.)?tiktok\.com\/@[\w.-]+\/video\/\d+\/?$/.test(l.url)
        ) {
          try {
            const x = await api<{ caption: string; creator: string }>(
              "/fueling/caption",
              { method: "POST", body: JSON.stringify({ url: l.url }) },
            );
            return {
              ...l,
              caption: x.caption,
              creator: l.creator || x.creator,
            };
          } catch {
            return l;
          }
        }
        return l;
      }),
    );
    setRows(next);
  }
  async function extract() {
    const { recipes } = await api<{ recipes: Result[] }>("/ai", {
      method: "POST",
      body: JSON.stringify({
        kind: "caption",
        requestId: crypto.randomUUID(),
        captions: rows.map((r) => r.caption),
        consent: true,
      }),
    });
    if (
      recipes.length !== rows.length ||
      new Set(recipes.map((x) => x.index)).size !== rows.length ||
      recipes.some(
        (x) =>
          !rows[x.index] ||
          !x.ingredients.length ||
          !x.steps.trim() ||
          x.calories <= 0,
      )
    )
      throw Error(
        "Missing recipe details. Check the captions for quantities and steps, then try again.",
      );
    setReview(
      recipes.map((r) => {
        const l = rows[r.index];
        return {
          id: crypto.randomUUID(),
          data: recipeSchema.parse({
            title: r.title,
            notes: "",
            assumptions: r.assumptions,
            servings: 1,
            foods: [
              {
                name: r.title,
                quantity: 1,
                unit: "serving",
                calories: r.calories,
                protein: r.protein,
                carbs: r.carbs,
                fat: r.fat,
                fiber: r.fiber,
              },
            ],
            prepInfo: {
              ...r,
              creator: l.creator || r.creator,
              platform: l.platform,
              source: l.url,
            },
          }),
        };
      }),
    );
  }
  return (
    <div className="stack">
      <h3>Import recipes from captions</h3>
      <textarea
        className="box"
        rows={3}
        aria-label="Recipe links"
        placeholder="Paste 1–6 Instagram or TikTok recipe links"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setRows([]);
        }}
      />
      <small>
        Use one link per line. Full TikTok video links are sent to TikTok for
        public captions. Paste Instagram captions or unavailable captions in the
        next step. No transcription.
      </small>
      <div>
        <Action className="moss" onClick={prepare}>
          Import recipes
        </Action>
      </div>
      {rows.map((l, i) => (
        <label key={l.url}>
          {l.platform} · {i + 1} · {l.creator || "Recipe caption"}
          <textarea
            className="box"
            rows={4}
            placeholder="Paste the caption with ingredients and instructions"
            maxLength={3000}
            value={l.caption}
            onChange={(e) =>
              setRows(
                rows.map((x, j) =>
                  j === i ? { ...x, caption: e.target.value } : x,
                ),
              )
            }
          />
        </label>
      ))}
      {rows.length > 0 &&
        (demo ? (
          <small>Recipe analysis is available in your signed-in journal.</small>
        ) : (
          <div>
            <Action
              className="primary"
              disabled={rows.some((x) => !x.caption.trim())}
              onClick={extract}
            >
              Send captions to Groq for estimates
            </Action>
          </div>
        ))}
      {notice && <p role="status">{notice}</p>}
      {!!review.length && (
        <Modal
          title="Review serving estimates"
          onClose={() => {
            if (!saving) setReview([]);
          }}
        >
          {review.map(({ data: r, id }) => (
            <section key={id}>
              <h3>
                {r.title} · {fmt(r.foods[0].calories)} kcal
              </h3>
              <p>
                {r.prepInfo?.creator} · {r.prepInfo?.prep} min ·{" "}
                {r.prepInfo?.best}
              </p>
              <p>
                Per serving · {r.foods[0].protein} g protein ·{" "}
                {r.foods[0].carbs} g carbs · {r.foods[0].fat} g fat
              </p>
              <ul>
                {r.prepInfo?.ingredients.map((x, i) => (
                  <li key={i}>
                    {x.name} · {x.quantity} {x.unit}
                  </li>
                ))}
              </ul>
              <p>{r.prepInfo?.steps}</p>
              <p>{r.assumptions}</p>
            </section>
          ))}
          <Action
            className="primary"
            onClick={async () => {
              setSaving(true);
              try {
                const saved: Recipe[] = [];
                for (const { id, data } of review)
                  saved.push(
                    (await save(
                      "recipe",
                      dayInZone(new Date(), settings.timezone),
                      data,
                      undefined,
                      id,
                    )) as Recipe,
                  );
                setReview([]);
                setRows([]);
                setText("");
                try {
                  await onSaved(saved);
                } catch {
                  setNotice(
                    "Recipes saved. Reload and rebalance to update the weekly plan.",
                  );
                }
              } finally {
                setSaving(false);
              }
            }}
          >
            Save recipes & plan week
          </Action>
        </Modal>
      )}
    </div>
  );
}
