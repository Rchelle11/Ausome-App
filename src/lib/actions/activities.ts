"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

const completionSchema = z.object({
  activity_id: z.string().uuid(),
  engagement: z.coerce.number().int().min(1).max(5).nullable(),
  assistance_level: z.enum(["full", "partial", "minimal", "none"]).nullable(),
  notes: z.string().trim().max(2000).nullable(),
});

export async function logCompletion(childId: string, input: z.input<typeof completionSchema>): Promise<ActionResult> {
  const parsed = completionSchema.safeParse(input);
  if (!parsed.success || !z.string().uuid().safeParse(childId).success) return { ok: false, error: "Please check the form" };
  const supabase = await createClient();
  const { error } = await supabase.from("activity_completions").insert({ ...parsed.data, child_id: childId });
  if (error) return { ok: false, error: error.message.includes("row-level") ? "You don't have permission to log activities for this child." : error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

const activitySchema = z.object({
  library: z.enum(["sensory", "learning"]),
  category: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1, "Title required").max(120),
  description: z.string().trim().max(2000).nullable(),
  objective: z.string().trim().max(1000).nullable(),
  materials: z.string().trim().max(1000).nullable(),
  instructions: z.string().trim().max(4000).nullable(),
  duration_min: z.coerce.number().int().min(0).max(600).nullable(),
  age_reference: z.string().trim().max(100).nullable(),
  difficulty: z.enum(["easy", "medium", "challenging"]).nullable(),
  adaptations: z.string().trim().max(2000).nullable(),
  safety_notes: z.string().trim().max(2000).nullable(),
});
export type ActivityInput = z.input<typeof activitySchema>;

/** Parents can add private activities to their own library (never marked as professionally reviewed). */
export async function createActivity(input: ActivityInput): Promise<ActionResult> {
  const cleaned = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v === "" ? null : v]));
  const parsed = activitySchema.safeParse(cleaned);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in" };
  const { error } = await supabase.from("activity_library").insert({ ...parsed.data, owner_id: user.id, published: false });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteActivity(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("activity_library").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteCompletion(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("activity_completions").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
