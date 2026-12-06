"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const schema = z.object({
  condition: z.enum(["asd", "adhd", "gdd", "speech_language_delay", "dld", "intellectual_disability", "learning_disability", "dcd", "down_syndrome", "cerebral_palsy", "other"]),
  other_label: opt(80),
  info_status: z.enum(["diagnosed", "under_assessment", "parent_concern"]),
  assessment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => (v ? v : null)),
  professional_name: opt(120),
  clinic_name: opt(160),
  notes: opt(2000),
  document_id: z.string().uuid().optional().or(z.literal("")).transform((v) => (v ? v : null)),
}).refine((v) => v.condition !== "other" || !!v.other_label, { message: "Please name the condition", path: ["other_label"] })
  .refine((v) => !v.assessment_date || v.assessment_date <= new Date().toISOString().slice(0, 10), { message: "The date can't be in the future", path: ["assessment_date"] });

export type ConditionInput = z.input<typeof schema>;

function friendly(msg: string) {
  if (msg.includes("duplicate key") || msg.includes("unique")) return "This condition is already on your child's profile. Edit the existing entry instead.";
  if (msg.includes("row-level security")) return "You don't have permission to change this child's profile.";
  if (msg.includes("INVALID_DOCUMENT")) return "That document doesn't belong to this child.";
  return "Something went wrong. Please try again.";
}

export async function saveCondition(childId: string, input: ConditionInput, id?: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(childId).success || (id && !z.string().uuid().safeParse(id).success)) return { ok: false, error: "Invalid request" };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in" };
  const q = id
    ? supabase.from("child_diagnosis_profiles").update(parsed.data, { count: "exact" }).eq("id", id).eq("child_id", childId)
    : supabase.from("child_diagnosis_profiles").insert({ ...parsed.data, child_id: childId }, { count: "exact" });
  const { error, count } = await q;
  if (error) return { ok: false, error: friendly(error.message) };
  if (!count) return { ok: false, error: friendly("row-level security") };
  revalidatePath(`/children/${childId}`);
  return { ok: true };
}

export async function deleteCondition(childId: string, id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid request" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("child_diagnosis_profiles").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message) };
  if (!count) return { ok: false, error: friendly("row-level security") };
  revalidatePath(`/children/${childId}`);
  return { ok: true };
}
