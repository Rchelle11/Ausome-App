"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

const taskSchema = z.object({ title: z.string().trim().min(1).max(60), icon: z.string().max(16).nullable(), duration_min: z.coerce.number().int().min(0).max(600).nullable() });
const routineSchema = z.object({
  name: z.string().trim().min(1, "Name required").max(80),
  routine_type: z.enum(["schedule", "first_then"]),
  reminder_time: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  tasks: z.array(taskSchema).min(1, "Add at least one step").max(20),
});
export type RoutineInput = z.input<typeof routineSchema>;

export async function saveRoutine(childId: string, input: RoutineInput, id?: string): Promise<ActionResult> {
  const parsed = routineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (parsed.data.routine_type === "first_then" && parsed.data.tasks.length !== 2) return { ok: false, error: "A First–Then board needs exactly two steps" };
  const supabase = await createClient();
  const { tasks, ...routine } = parsed.data;
  let routineId = id;
  if (id) {
    const { error } = await supabase.from("daily_routines").update(routine).eq("id", id).eq("child_id", childId);
    if (error) return { ok: false, error: error.message };
    const { error: delErr } = await supabase.from("routine_tasks").delete().eq("routine_id", id);
    if (delErr) return { ok: false, error: delErr.message };
  } else {
    const { data, error } = await supabase.from("daily_routines").insert({ ...routine, child_id: childId }).select("id").single();
    if (error) return { ok: false, error: error.message.includes("row-level") ? "You don't have permission to edit routines." : error.message };
    routineId = data.id;
  }
  const { error } = await supabase.from("routine_tasks").insert(tasks.map((t, i) => ({ ...t, position: i, routine_id: routineId, child_id: childId })));
  if (error) return { ok: false, error: error.message };
  revalidatePath("/routines");
  return { ok: true };
}

export async function deleteRoutine(childId: string, id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("daily_routines").delete().eq("id", id).eq("child_id", childId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/routines");
  return { ok: true };
}

/** Upsert today's completion log for a routine. */
export async function logRoutine(childId: string, routineId: string, date: string, completedTaskIds: string[], completed: boolean): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Invalid date" };
  const supabase = await createClient();
  const { error } = await supabase.from("routine_logs").upsert(
    { routine_id: routineId, child_id: childId, log_date: date, completed_task_ids: completedTaskIds, completed },
    { onConflict: "routine_id,log_date" },
  );
  if (error) return { ok: false, error: error.message };
  revalidatePath("/routines");
  return { ok: true };
}

/** Create a reminder notification for the current user. */
export async function createReminder(childId: string, title: string, dueAt: string): Promise<ActionResult> {
  const t = z.string().trim().min(1).max(120).safeParse(title);
  if (!t.success || Number.isNaN(Date.parse(dueAt))) return { ok: false, error: "Invalid reminder" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in" };
  const { error } = await supabase.from("notifications").insert({ user_id: user.id, child_id: childId, kind: "reminder", title: t.data, due_at: dueAt });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
