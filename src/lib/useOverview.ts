import { useEffect, useState, useRef } from "react";
import { api, useData } from "./store";
import { addDays } from "./domain";
import {
  checkSchema,
  recoveryLookback,
  type Check,
  type CheckDays,
} from "./overview";
export function useOverview(today: string) {
  const { demo, demoChecks, refreshWearable, hasMore, loadMore, entries } =
    useData();
  const [loaded, setLoaded] = useState<{ today: string; days: CheckDays }>();
  const [ai, setAi] = useState(false);
  const [error, setError] = useState("");
  const [sync, setSync] = useState("");
  const [busy, setBusy] = useState(false);
  const fetching = useRef(false);
  useEffect(() => {
    let live = true;
    if (!demo) {
      void api<CheckDays>("/overview?today=" + today)
        .then((days) => {
          if (live) setLoaded({ today, days });
        })
        .catch(() => {
          if (live) setError("Check-ins unavailable. Reload to retry.");
        });
      void api<{ ai: boolean }>("/capabilities")
        .then((r) => {
          if (live) setAi(r.ai);
        })
        .catch(() => {});
      void api<{ records?: number }>("/sync", {
        method: "POST",
        body: JSON.stringify({ manual: false }),
      })
        .then(async (r) => {
          if (live && r.records !== undefined) await refreshWearable();
        })
        .catch(() => {
          if (live)
            setSync("Showing saved wearable records. Sync unavailable.");
        });
    }
    return () => {
      live = false;
    };
  }, [demo, today, refreshWearable]);
  useEffect(() => {
    if (fetching.current || error) return;
    const more = (["activity", "wellness", "meal", "water"] as const).find(
      (k) =>
        hasMore(k) &&
        !entries.some(
          (e) =>
            e.kind === k &&
            e.date <
              (k === "meal" || k === "water"
                ? k === "meal"
                  ? addDays(today, -6)
                  : today
                : addDays(today, -recoveryLookback)),
        ),
    );
    if (more) {
      fetching.current = true;
      void loadMore(more)
        .catch(() =>
          setError(
            "Some older records could not load. Reload for complete comparisons.",
          ),
        )
        .finally(() => {
          fetching.current = false;
        });
    }
  }, [entries, hasMore, loadMore, error, today]);
  const days = demo
    ? demoChecks
    : loaded?.today === today
      ? loaded.days
      : undefined;
  async function save(date: string, patch: Check) {
    if (!days || busy) throw Error("Wait for check-ins to load.");
    const revision = days[date]?.revision ?? 0;
    const parsed = checkSchema.safeParse({ ...days[date]?.data, ...patch });
    if (!parsed.success)
      throw Error(
        "Check " +
          parsed.error.issues[0].path.join(" ") +
          " · " +
          parsed.error.issues[0].message,
      );
    const data = parsed.data;
    setBusy(true);
    try {
      const next = demo
        ? { data, revision: revision + 1 }
        : await api<CheckDays[string]>("/overview", {
            method: "PUT",
            body: JSON.stringify({ date, revision, data }),
          });
      if (demo) demoChecks[date] = next;
      setLoaded({ today, days: { ...days, [date]: next } });
    } finally {
      setBusy(false);
    }
  }
  return { days, ai, save, error, sync, busy };
}
