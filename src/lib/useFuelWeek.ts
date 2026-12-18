import { useEffect, useState, useRef } from "react";
import { api, useData } from "./store";
import { blankWeek, startOfWeek, type Week, type WeekState } from "./fueling";

export function useFuelWeek(date: string) {
  const { demo, demoWeeks } = useData(),
    monday = startOfWeek(date);
  const [loaded, setLoaded] = useState<{ key: string; state: WeekState }>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const key = "/fueling/week?monday=" + monday;
  useEffect(() => {
    let current = true;
    setError("");
    if (!demo)
      void api<WeekState>(key)
        .then((state) => {
          if (current) setLoaded({ key, state });
        })
        .catch((e) => {
          if (current) setError(e.message);
        });
    return () => {
      current = false;
    };
  }, [key, demo]);
  const state = demo
    ? (demoWeeks.get(key) ?? blankWeek())
    : loaded?.key === key
      ? loaded.state
      : undefined;
  async function update(fn: (w: Week) => void) {
    if (!state || lock.current)
      throw Error("Wait for the current week to finish saving.");
    lock.current = true;
    setBusy(true);
    try {
      const data = structuredClone(state.data);
      fn(data);
      const next = demo
        ? { revision: state.revision + 1, data }
        : await api<WeekState>(key, {
            method: "PUT",
            body: JSON.stringify({ revision: state.revision, data }),
          });
      if (demo) demoWeeks.set(key, next);
      setLoaded({ key, state: next });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { week: state?.data, update, error, busy, monday };
}
