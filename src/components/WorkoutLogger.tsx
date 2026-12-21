import { useState } from "react";
import { Play, Check, Plus, NotebookPen, Save } from "lucide-react";
import { planSlot, sessionSlot } from "../lib/workoutDrafts";
import { useData, useEntries } from "../lib/store";
import {
  dayInZone,
  kgToLb,
  lbToKg,
  safeVideoUrl,
  type Entry,
  type Plan,
  type Workout,
} from "../lib/domain";
import {
  emptySet,
  loadLabel,
  previousExercise,
  sessionFromPlan,
  addWorkbookVideos,
} from "../lib/workouts";
import { readWorkbook, suggestMapping, mapWorkbook } from "../lib/importer";
import { Action, Card, Field, Modal } from "./ui";

export function PlanWorkout({
  plans,
  onEdit,
  onDelete,
  onUpdatePlan,
  onSave,
}: {
  plans: Entry<"plan">[];
  onEdit: (plan: Entry<"plan">) => void;
  onDelete: (id: string) => Promise<void>;
  onUpdatePlan: (entry: Entry<"plan">, data: Plan) => Promise<void>;
  onSave: (date: string, data: Workout, requestId: string) => Promise<void>;
}) {
  const { settings, drafts } = useData();
  const [resume] = useState(() => drafts.lastPlan(plans));
  const [planId, setPlanId] = useState(resume?.planId ?? "");
  const [dayIndex, setDayIndex] = useState(resume?.index ?? 0);
  const [dirty, setDirty] = useState(false);
  const [videoStatus, setVideoStatus] = useState("");
  const [videoError, setVideoError] = useState("");
  const [readingVideos, setReadingVideos] = useState(false);
  const plan = plans.find((p) => p.id === planId) || plans[0];
  if (!plan) return null;
  const index = Math.min(dayIndex, plan.data.days.length - 1);
  const selected = plan.data.days[index];
  const weeks = [...new Set(plan.data.days.map((d) => d.week))];
  function change(action: () => void) {
    if (
      dirty &&
      !confirm(
        "Your latest changes could not be saved on this device. Leave this workout anyway?",
      )
    )
      return;
    setDirty(false);
    action();
  }
  return (
    <div className="workout-focus">
      <Card className="workout-selector">
        <Field label="Plan">
          <select
            value={plan.id}
            onChange={(e) =>
              change(() => {
                setPlanId(e.target.value);
                setDayIndex(0);
              })
            }
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.data.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Week">
          <select
            value={selected.week}
            onChange={(e) =>
              change(() =>
                setDayIndex(
                  plan.data.days.findIndex((d) => d.week === e.target.value),
                ),
              )
            }
          >
            {weeks.map((week) => (
              <option key={week} value={week}>
                {week}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Workout">
          <select
            value={index}
            onChange={(e) => change(() => setDayIndex(Number(e.target.value)))}
          >
            {plan.data.days.map(
              (d, i) =>
                d.week === selected.week && (
                  <option key={i} value={i}>
                    {d.day}
                  </option>
                ),
            )}
          </select>
        </Field>
      </Card>
      <WorkoutLogger
        key={`${plan.id}:${plan.updatedAt}:${index}`}
        draftSlot={planSlot(plan.id, index)}
        initial={sessionFromPlan(plan, index)}
        initialDate={dayInZone(new Date(), settings.timezone)}
        inline
        onDirty={setDirty}
        onClose={() => {}}
        onSave={onSave}
      />
      <details className="workout-options">
        <summary>Manage plan</summary>
        <Field
          label="Add demonstration links from workbook"
          hint="Adds missing video links to matching exercise names; your workouts stay the same."
        >
          <input
            type="file"
            accept=".xlsx,.csv"
            disabled={readingVideos}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (
                !file ||
                (dirty &&
                  !confirm(
                    "Your latest changes could not be saved. Update demonstration links anyway?",
                  ))
              )
                return;
              setReadingVideos(true);
              setVideoStatus("");
              setVideoError("");
              try {
                const book = await readWorkbook(file);
                const imported = mapWorkbook(
                  book,
                  book.sheets.map(suggestMapping),
                  "Video links",
                );
                const result = addWorkbookVideos(plan.data, imported);
                if (result.added) {
                  await onUpdatePlan(plan, result.plan);
                  setDirty(false);
                }
                setVideoStatus(
                  result.added
                    ? `Added demonstration links to ${result.added} exercises.`
                    : "No missing links could be matched. Existing links were kept.",
                );
              } catch (error) {
                setVideoError((error as Error).message);
              } finally {
                setReadingVideos(false);
              }
            }}
          />
        </Field>
        {readingVideos && <p role="status">Reading demonstration links…</p>}
        {videoStatus && <p role="status">{videoStatus}</p>}
        {videoError && (
          <p className="error" role="alert">
            {videoError}
          </p>
        )}
        <div className="split">
          <button className="text-button" onClick={() => onEdit(plan)}>
            Edit plan
          </button>
          <Action
            className="text-button danger-text"
            onClick={async () => {
              if (
                confirm(
                  "Delete this plan and its unfinished drafts? Completed workouts are kept.",
                )
              )
                await onDelete(plan.id);
            }}
          >
            Delete plan
          </Action>
        </div>
      </details>
    </div>
  );
}

export function WorkoutLogger({
  initial,
  initialDate,
  editingId,
  draftSlot = sessionSlot(editingId),
  inline = false,
  onDirty,
  onClose,
  onSave,
}: {
  initial: Workout;
  initialDate: string;
  editingId?: string;
  draftSlot?: string;
  inline?: boolean;
  onDirty?: (dirty: boolean) => void;
  onClose: () => void;
  onSave: (date: string, data: Workout, requestId: string) => Promise<void>;
}) {
  const sessions = useEntries("session"),
    activities = useEntries("activity");
  const { settings, hasMore, loadMore, drafts, demo } = useData();
  const [loaded] = useState(() => drafts.read(draftSlot));
  const [draft, setDraft] = useState(loaded.draft);
  const [storageError, setStorageError] = useState(loaded.error);
  const [saving, setSaving] = useState(false);
  const originalVersion = sessions.find((s) => s.id === editingId)?.updatedAt;
  const staleEdit =
    !!editingId && !!draft && draft.originalVersion !== originalVersion;
  const [date, setDate] = useState(loaded.draft?.date ?? initialDate);
  const [finished, setFinished] = useState(false);
  const [openNotes, setOpenNotes] = useState<number[]>([]);
  function freshSession(forDate: string): Workout {
    if (editingId) return initial;
    return {
      ...initial,
      exercises: initial.exercises.map((exercise) => {
        const last = previousExercise(
          sessions,
          exercise.name,
          exercise.mode,
          forDate,
        );
        return { ...exercise, loadMode: last?.loadMode ?? "weight" };
      }),
    };
  }
  const [data, setData] = useState(
    () => loaded.draft?.data ?? freshSession(initialDate),
  );
  const imperial = settings.units === "imperial",
    unit = imperial ? "lb" : "kg";
  const displayWeight = (kg: number) =>
    imperial ? Math.round(kgToLb(kg) * 100) / 100 : kg;
  function update(value: Workout, nextDate = date) {
    setData(value);
    setDate(nextDate);
    // Commit during the input event. Mobile browsers can kill a background
    // page without firing unload events or running a pending timer.
    const saved = drafts.write(
      draftSlot,
      draft,
      value,
      nextDate,
      draft ? draft.originalVersion : originalVersion,
    );
    if (saved) setDraft(saved);
    setStorageError(!saved);
    onDirty?.(!saved);
  }
  function resetWorkout() {
    const nextDate = editingId
      ? initialDate
      : dayInZone(new Date(), settings.timezone);
    setDate(nextDate);
    setData(freshSession(nextDate));
    setOpenNotes([]);
    setFinished(false);
    setDraft(null);
    setStorageError(false);
    onDirty?.(false);
  }
  function updateExercise(
    index: number,
    patch: Partial<Workout["exercises"][number]>,
  ) {
    update({
      ...data,
      exercises: data.exercises.map((e, i) =>
        i === index ? { ...e, ...patch } : e,
      ),
    });
  }
  function updateSet(
    index: number,
    setIndex: number,
    patch: Partial<Workout["exercises"][number]["sets"][number]>,
  ) {
    updateExercise(index, {
      sets: data.exercises[index].sets.map((s, i) =>
        i === setIndex ? { ...s, ...patch } : s,
      ),
    });
  }
  function changeLoadMode(index: number, mode: "weight" | "plates") {
    const exercise = data.exercises[index];
    if ((exercise.loadMode ?? "weight") === mode) return;
    if (
      exercise.sets.some((s) => s.kg != null || s.plates != null) &&
      !confirm(
        "Switch units and clear this exercise’s load entries? Your reps and notes will stay.",
      )
    )
      return;
    updateExercise(index, {
      loadMode: mode,
      sets: exercise.sets.map((s) => ({ ...s, kg: null, plates: null })),
    });
  }
  const setCount = data.exercises.reduce((n, e) => n + e.sets.length, 0);
  const content = finished ? (
    <Card className="workout-finished">
      <Check size={28} />
      <h2>Workout saved.</h2>
      <button className="button secondary" onClick={resetWorkout}>
        Log another workout
      </button>
    </Card>
  ) : (
    <fieldset className="workout-fields" disabled={saving}>
      <div className="workout-day-heading">
        <div>
          <p className="eyebrow">
            {data.exercises.length}{" "}
            {data.exercises.length === 1 ? "exercise" : "exercises"} ·{" "}
            {setCount} {setCount === 1 ? "set" : "sets"}
          </p>
          <h2>{data.title}</h2>
        </div>
        {(!inline || date !== dayInZone(new Date(), settings.timezone)) && (
          <span className="muted">{date}</span>
        )}
      </div>
      <div className="workout-autosave">
        {storageError ? (
          <span role="alert">
            Draft unavailable. Save the session before leaving.
          </span>
        ) : (
          <span role="status">
            <Save size={15} />
            {draft
              ? loaded.draft === draft
                ? "Draft restored"
                : "Draft saved"
              : "Auto-save"}{" "}
            · {demo ? "this tab" : "this device"}
          </span>
        )}
        {draft && (
          <button
            className="text-button"
            onClick={() => {
              if (
                !confirm(
                  "Discard this workout draft? Your completed sessions will stay unchanged.",
                )
              )
                return;
              if (drafts.remove(draftSlot, draft)) resetWorkout();
              else setStorageError(true);
            }}
          >
            Discard draft
          </button>
        )}
      </div>
      {staleEdit && (
        <p role="alert">
          The completed session changed after this draft was started. Review
          your notes before discarding the draft and reopening the latest
          version.
        </p>
      )}
      <div className="workout-grid">
        {data.exercises.map((exercise, index) => {
          const plates = exercise.loadMode === "plates";
          const noteOpen = openNotes.includes(index);
          const planned = data.planned[index];
          const video = safeVideoUrl(planned?.videoUrl);
          const previous = previousExercise(
            sessions,
            exercise.name,
            exercise.mode,
            date,
            editingId,
          );
          return (
            <section
              className={`card workout-exercise${exercise.skipped ? " is-skipped" : ""}`}
              key={index}
              aria-label={exercise.name}
            >
              <div className="workout-exercise-heading">
                <span className="workout-number">{index + 1}</span>
                <h3>{exercise.name}</h3>
                {video ? (
                  <a
                    className="workout-play"
                    href={video}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Watch ${exercise.name} demonstration`}
                    title="Watch demonstration"
                  >
                    <Play size={19} fill="currentColor" />
                  </a>
                ) : (
                  <button
                    className="workout-play"
                    disabled
                    aria-label={`No demonstration link for ${exercise.name}`}
                    title="No demonstration link. Re-import your workbook to include its links."
                  >
                    <Play size={19} />
                  </button>
                )}
              </div>
              <div className="workout-load-row">
                {planned?.reps && (
                  <span className="workout-target">{planned.reps} reps</span>
                )}
                <div
                  className="segmented load-mode"
                  role="group"
                  aria-label={exercise.name + " load type"}
                >
                  <button
                    aria-pressed={!plates}
                    className={!plates ? "selected" : ""}
                    onClick={() => changeLoadMode(index, "weight")}
                  >
                    Weight
                  </button>
                  <button
                    aria-pressed={plates}
                    className={plates ? "selected" : ""}
                    onClick={() => changeLoadMode(index, "plates")}
                  >
                    Plates
                  </button>
                </div>
              </div>
              {plates && (
                <p className="plate-hint">
                  Enter the total plate count for each set.
                </p>
              )}
              <table className="workout-set-table">
                <thead>
                  <tr>
                    <th scope="col">Set</th>
                    <th scope="col">Previous</th>
                    <th scope="col">
                      {plates ? (
                        "Plates"
                      ) : (
                        <>
                          Weight <small>({unit})</small>
                        </>
                      )}
                    </th>
                    <th scope="col">Reps</th>
                  </tr>
                </thead>
                <tbody>
                  {exercise.sets.map((set, j) => {
                    const prior = previous?.sets[j];
                    return (
                      <tr key={j} className={set.skipped ? "is-skipped" : ""}>
                        <th scope="row">{j + 1}</th>
                        <td className="workout-previous">
                          {prior &&
                          !prior.skipped &&
                          (prior.kg !== null ||
                            prior.plates != null ||
                            prior.reps !== null)
                            ? `${loadLabel(prior, imperial)} × ${prior.reps ?? "—"}`
                            : "—"}
                        </td>
                        <td>
                          <input
                            aria-label={`${exercise.name} set ${j + 1} ${plates ? "plates" : "weight (" + unit + ")"}`}
                            type="number"
                            inputMode={plates ? "numeric" : "decimal"}
                            min="0"
                            step={plates ? "1" : "any"}
                            placeholder="—"
                            disabled={exercise.skipped || set.skipped}
                            value={
                              plates
                                ? (set.plates ?? "")
                                : set.kg === null
                                  ? ""
                                  : displayWeight(set.kg)
                            }
                            onChange={(e) =>
                              updateSet(
                                index,
                                j,
                                plates
                                  ? {
                                      plates:
                                        e.target.value === ""
                                          ? null
                                          : Number(e.target.value),
                                      kg: null,
                                    }
                                  : {
                                      kg:
                                        e.target.value === ""
                                          ? null
                                          : imperial
                                            ? lbToKg(Number(e.target.value))
                                            : Number(e.target.value),
                                    },
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`${exercise.name} set ${j + 1} reps`}
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="1"
                            placeholder="—"
                            disabled={exercise.skipped || set.skipped}
                            value={set.reps ?? ""}
                            onChange={(e) =>
                              updateSet(index, j, {
                                reps:
                                  e.target.value === ""
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="set-actions">
                <button
                  className="workout-add-set"
                  disabled={exercise.sets.length >= 100}
                  onClick={() =>
                    updateExercise(index, {
                      sets: [...exercise.sets, emptySet()],
                    })
                  }
                >
                  <Plus size={15} /> Add set
                </button>
                <button
                  className="workout-add-set note-toggle"
                  aria-expanded={noteOpen}
                  onClick={() =>
                    setOpenNotes((notes) =>
                      noteOpen
                        ? notes.filter((n) => n !== index)
                        : [...notes, index],
                    )
                  }
                >
                  <NotebookPen size={15} />
                  {noteOpen
                    ? "Hide note"
                    : exercise.notes
                      ? "Edit note"
                      : previous?.notes
                        ? "Notes"
                        : "Add note"}
                </button>
              </div>
              {noteOpen && (
                <div className="exercise-notes">
                  {previous?.notes && (
                    <p className="diary-text muted">
                      Last time · {previous.notes}
                    </p>
                  )}
                  <Field label={exercise.name + " notes"}>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      placeholder="Setup, technique or how this felt…"
                      value={exercise.notes ?? ""}
                      onChange={(e) =>
                        updateExercise(index, { notes: e.target.value })
                      }
                    />
                  </Field>
                </div>
              )}
              <details className="workout-options">
                <summary>Exercise options</summary>
                {planned?.instructions && <p>{planned.instructions}</p>}
                {planned?.alternatives && (
                  <p className="muted">Alternatives: {planned.alternatives}</p>
                )}
                <div className="form-grid">
                  <Field label="Exercise name">
                    <input
                      value={exercise.name}
                      onChange={(e) =>
                        updateExercise(index, { name: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Exercise type">
                    <select
                      value={exercise.mode}
                      onChange={(e) =>
                        updateExercise(index, {
                          mode: e.target.value as typeof exercise.mode,
                        })
                      }
                    >
                      {["strength", "bodyweight", "cardio", "other"].map(
                        (mode) => (
                          <option key={mode}>{mode}</option>
                        ),
                      )}
                    </select>
                  </Field>
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={exercise.skipped}
                    onChange={(e) =>
                      updateExercise(index, { skipped: e.target.checked })
                    }
                  />{" "}
                  Skip exercise
                </label>
                {exercise.sets.map((set, j) => (
                  <div className="workout-extra-set" key={j}>
                    <strong>Set {j + 1}</strong>
                    <div className="form-grid">
                      {(["seconds", "metres", "effort", "rest"] as const).map(
                        (key) => (
                          <Field
                            key={key}
                            label={key === "effort" ? "RPE / RIR" : key}
                          >
                            <input
                              type={
                                key === "seconds" || key === "metres"
                                  ? "number"
                                  : "text"
                              }
                              min="0"
                              value={set[key] ?? ""}
                              onChange={(e) =>
                                updateSet(index, j, {
                                  [key]:
                                    key === "seconds" || key === "metres"
                                      ? e.target.value === ""
                                        ? null
                                        : Number(e.target.value)
                                      : e.target.value,
                                })
                              }
                            />
                          </Field>
                        ),
                      )}
                    </div>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={set.skipped}
                        onChange={(e) =>
                          updateSet(index, j, { skipped: e.target.checked })
                        }
                      />{" "}
                      Skip set
                    </label>
                  </div>
                ))}
              </details>
            </section>
          );
        })}
      </div>
      <button
        className="text-button"
        onClick={() =>
          update({
            ...data,
            exercises: [
              ...data.exercises,
              {
                name: "New exercise",
                mode: "strength",
                skipped: false,
                sets: [emptySet()],
              },
            ],
          })
        }
      >
        + Add exercise
      </button>
      <div className="workout-diary">
        <Field label="Workout diary">
          <textarea
            rows={3}
            maxLength={2000}
            placeholder="How did today’s workout go? What would you change next time?"
            value={data.notes}
            onChange={(e) => update({ ...data, notes: e.target.value })}
          />
        </Field>
      </div>
      <details className="workout-options">
        <summary>Workout details</summary>
        <div className="form-grid">
          <Field label="Session title">
            <input
              value={data.title}
              onChange={(e) => update({ ...data, title: e.target.value })}
            />
          </Field>
          <Field label="Date">
            <input
              type="date"
              value={date}
              onChange={(e) => update(data, e.target.value)}
            />
          </Field>
        </div>
        <Field label="Link a wearable activity (optional)">
          <select
            value={data.activityId || ""}
            onChange={(e) =>
              update({ ...data, activityId: e.target.value || null })
            }
          >
            <option value="">No linked activity</option>
            {activities.map((a) => (
              <option key={a.id} value={a.id}>
                {a.date} · {a.data.name}
              </option>
            ))}
          </select>
        </Field>
        {hasMore("activity") && (
          <Action className="text-button" onClick={() => loadMore("activity")}>
            Load earlier activities
          </Action>
        )}
        {hasMore("session") && (
          <Action className="text-button" onClick={() => loadMore("session")}>
            Load older workout history
          </Action>
        )}
      </details>
      <div className="workout-save">
        {draft && !storageError && (
          <p className="small muted">
            Your draft stays {demo ? "in this tab" : "on this device"}. Save to
            add the workout to your history.
          </p>
        )}
        <Action
          disabled={staleEdit}
          onClick={async () => {
            if (
              data.exercises.some((e) =>
                e.sets.some(
                  (s) =>
                    s.plates != null &&
                    (!Number.isInteger(s.plates) || s.plates < 0),
                ),
              )
            )
              throw new Error(
                "Enter plate counts as whole numbers of zero or more.",
              );
            setSaving(true);
            try {
              await onSave(
                date,
                data,
                (!storageError && draft?.requestId) || crypto.randomUUID(),
              );
              if (draft) drafts.remove(draftSlot, draft);
              setDraft(null);
              setFinished(true);
              onDirty?.(false);
            } finally {
              setSaving(false);
            }
          }}
        >
          <Check size={18} /> Save completed session
        </Action>
      </div>
    </fieldset>
  );
  return inline ? (
    <div className="workout-logger">{content}</div>
  ) : (
    <Modal title="Your workout" onClose={onClose}>
      {content}
    </Modal>
  );
}
