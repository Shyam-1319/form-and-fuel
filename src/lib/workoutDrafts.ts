import { z } from "zod";
import { sessionSchema, type Entry, type Workout } from "./domain";

// A partially typed workout can have blank names, fractional plate counts, etc.
// Only the completed-session path should enforce final values.
const exercise = sessionSchema.shape.exercises.element;
const set = exercise.shape.sets.element;
const amount = z.number().nullable();
const draftSchema = z.object({
  date: z.string(),
  savedAt: z.number(),
  requestId: z.string().uuid(),
  originalVersion: z.string().optional(),
  data: sessionSchema.extend({
    title: z.string(),
    notes: z.string(),
    exercises: z.array(
      z.object({
        ...exercise.shape,
        name: z.string(),
        notes: z.string().optional(),
        sets: z.array(
          set.extend({
            kg: amount,
            reps: amount,
            seconds: amount,
            metres: amount,
            plates: amount.optional(),
            effort: z.string(),
            rest: z.string(),
          }),
        ),
      }),
    ),
  }),
});
export type WorkoutDraft = z.infer<typeof draftSchema>;
export const planSlot = (id: string, index: number) => `plan:${id}:${index}`;
export const sessionSlot = (id?: string) => (id ? "edit:" + id : "manual");

export class WorkoutDrafts {
  private prefix: string;
  constructor(private account: string | null) {
    this.prefix =
      "form-fuel:workout:v1:" +
      (account === null ? "demo" : encodeURIComponent(account)) +
      ":";
  }

  private get storage() {
    return this.account === null ? sessionStorage : localStorage;
  }

  read(slot: string) {
    try {
      const raw = this.storage.getItem(this.prefix + slot);
      return {
        draft: raw === null ? null : draftSchema.parse(JSON.parse(raw)),
        error: false,
      };
    } catch {
      return { draft: null, error: true };
    }
  }

  // Never replace a draft another tab updated or completed.
  write(
    slot: string,
    prior: WorkoutDraft | null,
    data: Workout,
    date: string,
    originalVersion?: string,
  ): WorkoutDraft | null {
    const draft = {
      data,
      date,
      savedAt: Date.now(),
      requestId: crypto.randomUUID(),
      originalVersion,
    };
    try {
      const existing = this.read(slot);
      if (existing.error || existing.draft?.requestId !== prior?.requestId)
        return null;
      this.storage.setItem(this.prefix + slot, JSON.stringify(draft));
      return draft;
    } catch {
      return null;
    }
  }

  remove(slot: string, draft: WorkoutDraft) {
    try {
      const existing = this.read(slot);
      if (existing.error || existing.draft?.requestId !== draft.requestId)
        return false;
      this.storage.removeItem(this.prefix + slot);
      return true;
    } catch {
      return false;
    }
  }

  private slots(prefix: string) {
    try {
      return Object.keys(this.storage)
        .filter((key) => key.startsWith(this.prefix + prefix))
        .map((key) => key.slice(this.prefix.length));
    } catch {
      return [];
    }
  }

  clear(prefix = "") {
    for (const slot of this.slots(prefix)) {
      try {
        this.storage.removeItem(this.prefix + slot);
      } catch {
        return false;
      }
    }
    return true;
  }

  hasDrafts() {
    return this.slots("").length > 0;
  }

  lastPlan(plans: Entry<"plan">[]) {
    let latest: { planId: string; index: number; time: number } | undefined;
    for (const slot of this.slots("plan:")) {
      const draft = this.read(slot).draft;
      if (!draft || (latest && latest.time >= draft.savedAt)) continue;
      const plan = plans.find((p) => p.id === draft.data.planId);
      const index = Number(slot.split(":").at(-1));
      if (plan?.data.days[index] && slot === planSlot(plan.id, index)) {
        latest = { planId: plan.id, index, time: draft.savedAt };
      }
    }
    return latest;
  }
}
