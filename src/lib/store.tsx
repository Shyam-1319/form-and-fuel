import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { demoData } from "./demo";
import { WorkoutDrafts } from "./workoutDrafts";
import type { CheckDays } from "./overview";
import type { WeekState } from "./fueling";
import {
  editableSchemas,
  daySchema,
  defaults,
  type Settings,
  type Entry,
  type Kind,
  type DataByKind,
  type EditableKind,
} from "./domain";
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    credentials: "same-origin",
    cache: "no-store",
  });
  const result = (await response.json()) as {
    error?: string | { message?: string };
    message?: string;
  };
  if (!response.ok)
    throw new Error(
      (typeof result.error === "object"
        ? result.error.message
        : result.error) ||
        result.message ||
        "Request failed",
    );
  return result as T;
}
type Store = {
  drafts: WorkoutDrafts;
  demoChecks: CheckDays;
  demoWeeks: Map<string, WeekState>;
  demo: boolean;
  settings: Settings;
  entries: Entry[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  refreshWearable: () => Promise<void>;
  save: <K extends EditableKind>(
    kind: K,
    date: string,
    data: DataByKind[K],
    id?: string,
    requestId?: string,
  ) => Promise<Entry>;
  remove: (id: string) => Promise<void>;
  findMeals: (
    query: string,
    from: string,
    to: string,
    cursor?: string,
  ) => Promise<{ items: Entry<"meal">[]; cursor: string | null }>;
  copyMeals: (
    date: string,
    meals: DataByKind["meal"][],
    requestId: string,
  ) => Promise<void>;
  saveSettings: (value: Settings) => Promise<void>;
  loadMore: (kind: Kind) => Promise<void>;
  hasMore: (kind: Kind) => boolean;
  reset: () => void;
};
const Context = createContext<Store | null>(null);
const kinds: Kind[] = [
  "meal",
  "recipe",
  "weight",
  "water",
  "measurement",
  "plan",
  "session",
  "wellness",
  "activity",
];
export function DataProvider({
  demo,
  drafts,
  children,
}: {
  demo: boolean;
  drafts: WorkoutDrafts;
  children: ReactNode;
}) {
  const [initial] = useState(() =>
    demo ? demoData() : { settings: defaults, entries: [] },
  );
  const [settings, setSettings] = useState(initial.settings);
  const [demoRevision, setDemoRevision] = useState(0);
  const [demoWeeks] = useState(() => new Map<string, WeekState>());
  const [demoChecks, setDemoChecks] = useState<CheckDays>({});
  const [entries, setEntries] = useState<Entry[]>(initial.entries);
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [cursors, setCursors] = useState<Partial<Record<Kind, string | null>>>(
    {},
  );
  const refresh = useCallback(async () => {
    if (demo) return;
    setLoading(true);
    setError("");
    try {
      const [profile, ...pages] = await Promise.all([
        api<Settings>("/settings"),
        ...kinds.map((kind) =>
          api<{ items: Entry[]; cursor: string | null }>(
            `/records?kind=${kind}&limit=200`,
          ),
        ),
      ]);
      setSettings(profile as Settings);
      const list = pages as { items: Entry[]; cursor: string | null }[];
      setEntries(list.flatMap((p) => p.items));
      setCursors(Object.fromEntries(kinds.map((k, i) => [k, list[i].cursor])));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [demo]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const refreshWearable = useCallback(async () => {
    if (demo) return;
    const kinds = ["wellness", "activity"] as const;
    const pages = await Promise.all(
      kinds.map((kind) =>
        api<{ items: Entry[]; cursor: string | null }>(
          `/records?kind=${kind}&limit=200`,
        ),
      ),
    );
    setEntries((all) => [
      ...all.filter((e) => e.kind !== "wellness" && e.kind !== "activity"),
      ...pages.flatMap((page) => page.items),
    ]);
    setCursors((all) => ({
      ...all,
      ...Object.fromEntries(kinds.map((kind, i) => [kind, pages[i].cursor])),
    }));
  }, [demo]);
  async function save<K extends EditableKind>(
    kind: K,
    date: string,
    data: DataByKind[K],
    id?: string,
    requestId: string = crypto.randomUUID(),
  ): Promise<Entry> {
    daySchema.parse(date);
    editableSchemas[kind].parse(data);
    const old = entries.find((e) => e.id === id);
    const now = new Date().toISOString();
    const entry: Entry = demo
      ? {
          id: id || crypto.randomUUID(),
          kind,
          date,
          data,
          createdAt: old?.createdAt || now,
          updatedAt: now,
        }
      : await api<Entry>(id ? `/records/${id}` : "/records", {
          method: id ? "PUT" : "POST",
          body: JSON.stringify(
            id
              ? { date, data, updatedAt: old?.updatedAt }
              : { kind, date, data, requestId },
          ),
        });
    setEntries((all) => [entry, ...all.filter((e) => e.id !== entry.id)]);
    return entry;
  }
  async function remove(id: string) {
    if (!demo) await api(`/records/${id}`, { method: "DELETE" });
    const kind = entries.find((e) => e.id === id)?.kind;
    if (kind === "plan") drafts.clear("plan:" + id + ":");
    if (kind === "session") drafts.clear("edit:" + id);
    setEntries((all) => all.filter((e) => e.id !== id));
  }
  const findMeals = useCallback(
    async (query: string, from: string, to: string, cursor?: string) => {
      const params = new URLSearchParams({
        kind: "meal",
        q: query,
        from: from || "1900-01-01",
        to: to || "9999-12-31",
        limit: "50",
      });
      if (cursor) params.set("cursor", cursor);
      const result = await api<{
        items: Entry<"meal">[];
        cursor: string | null;
      }>(`/records?${params}`);
      setEntries((all) => [
        ...all.filter((e) => !result.items.some((item) => item.id === e.id)),
        ...result.items,
      ]);
      return result;
    },
    [],
  );
  async function copyMeals(
    date: string,
    meals: DataByKind["meal"][],
    requestId: string,
  ) {
    daySchema.parse(date);
    if (!meals.length || meals.length > 100)
      throw new Error("Select between 1 and 100 meals");
    meals.forEach((meal) => editableSchemas.meal.parse(meal));
    const now = new Date().toISOString();
    const items: Entry[] = demo
      ? meals.map((meal, index) => ({
          id: `${requestId}-${index}`,
          kind: "meal",
          date,
          data: { ...meal, source: "copy" },
          createdAt: now,
          updatedAt: now,
        }))
      : (
          await api<{ items: Entry[] }>("/meals/copy-day", {
            method: "POST",
            body: JSON.stringify({ date, meals, requestId }),
          })
        ).items;
    setEntries((all) => [
      ...items,
      ...all.filter((entry) => !items.some((item) => item.id === entry.id)),
    ]);
  }
  async function saveSettings(value: Settings) {
    if (!demo)
      await api("/settings", { method: "PUT", body: JSON.stringify(value) });
    setSettings(value);
  }
  async function loadMore(kind: Kind) {
    const cursor = cursors[kind];
    if (!cursor || demo) return;
    const page = await api<{ items: Entry[]; cursor: string | null }>(
      `/records?kind=${kind}&limit=200&cursor=${encodeURIComponent(cursor)}`,
    );
    setEntries((all) => [
      ...all,
      ...page.items.filter((p) => !all.some((e) => e.id === p.id)),
    ]);
    setCursors((all) => ({ ...all, [kind]: page.cursor }));
  }
  return (
    <Context.Provider
      key={demoRevision}
      value={{
        drafts,
        demoWeeks,
        demoChecks,
        demo,
        settings,
        entries,
        loading,
        error,
        refresh,
        refreshWearable,
        save,
        remove,
        findMeals,
        copyMeals,
        saveSettings,
        loadMore,
        hasMore: (kind) => !!cursors[kind],
        reset: () => {
          if (!demo) return;
          drafts.clear();
          setDemoRevision((revision) => revision + 1);
          demoWeeks.clear();
          setDemoChecks({});
          const next = demoData();
          setSettings(next.settings);
          setEntries(next.entries);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useData() {
  const value = useContext(Context);
  if (!value) throw new Error("Data context missing");
  return value;
}
export function useEntries<K extends Kind>(kind: K) {
  return useData()
    .entries.filter((e) => e.kind === kind)
    .sort((a, b) => b.date.localeCompare(a.date)) as Entry<K>[];
}
