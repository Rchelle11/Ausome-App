"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ageFromBirthday } from "@/lib/utils";
import { buildSummary, questionsForAge, type AnswerRow, type Question } from "@/lib/development/summary";
import type { ActionResult } from "./records";

const uuid = z.string().uuid();

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("parent_profiles").select("language").eq("user_id", user.id).maybeSingle();
  return { supabase, user, fil: data?.language === "fil" };
}
const NOT_SIGNED_IN = { ok: false as const, error: "Please sign in again." };
const friendly = (m: string, fil: boolean) =>
  /row-level security|Forbidden|permission denied/i.test(m)
    ? (fil ? "Wala kang pahintulot na baguhin ang records ng batang ito." : "You don't have permission to change this child's records.")
    : m;

export async function startSession(childId: string): Promise<ActionResult<{ id: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(childId).success) return { ok: false, error: "Invalid id" };
  const { data: child } = await c.supabase.from("child_profiles").select("birthday").eq("id", childId).single();
  if (!child) return { ok: false, error: "Child not found" };
  const months = ageFromBirthday(child.birthday).months;
  const { data, error } = await c.supabase.from("parent_observation_sessions").insert({ child_id: childId, child_age_months: Math.min(120, Math.max(0, months)) }).select("id").single();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/development", "layout");
  return { ok: true, data: { id: data.id } };
}

const answerSchema = z.object({
  session_id: uuid, child_id: uuid, question_id: uuid,
  answer: z.enum(["consistently", "sometimes", "not_yet", "not_sure", "not_applicable"]),
  notes: z.string().max(1000).optional().nullable(),
});

export async function saveAnswer(input: z.input<typeof answerSchema>): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = answerSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { error } = await c.supabase.from("parent_observation_answers")
    .upsert({ ...p.data, notes: p.data.notes?.trim() || null }, { onConflict: "session_id,question_id" });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

export async function clearAnswer(sessionId: string, questionId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("parent_observation_answers").delete().eq("session_id", sessionId).eq("question_id", questionId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

/** Organises the answers by fixed rules and saves (or updates) the summary. */
export async function completeSession(sessionId: string): Promise<ActionResult<{ summaryId: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(sessionId).success) return { ok: false, error: "Invalid id" };
  const { data: session } = await c.supabase.from("parent_observation_sessions").select("id,child_id,child_age_months").eq("id", sessionId).single();
  if (!session) return { ok: false, error: "Not found" };
  const [{ data: qs }, { data: answers }] = await Promise.all([
    c.supabase.from("developmental_guide_questions").select("id,key,domain,kind,text_en,text_fil,min_age_months,max_age_months").eq("active", true).order("position"),
    c.supabase.from("parent_observation_answers").select("question_id,answer,notes").eq("session_id", sessionId),
  ]);
  if (!answers?.length) return { ok: false, error: c.fil ? "Sagutin muna ang kahit isang tanong." : "Please answer at least one question first." };
  const applicable = questionsForAge(qs ?? [], session.child_age_months);
  const questions: Question[] = applicable.map((q) => ({ id: q.id, key: q.key, domain: q.domain, kind: q.kind as Question["kind"], text: c.fil ? q.text_fil : q.text_en }));
  const summary = buildSummary(questions, answers as AnswerRow[], session.child_age_months);
  const language = c.fil ? "fil" : "en";
  const { data: existing } = await c.supabase.from("observation_summaries").select("id").eq("session_id", sessionId).maybeSingle();
  const res = existing
    ? await c.supabase.from("observation_summaries").update({ summary, language }).eq("id", existing.id).select("id").single()
    : await c.supabase.from("observation_summaries").insert({ session_id: sessionId, child_id: session.child_id, summary, language }).select("id").single();
  if (res.error) return { ok: false, error: friendly(res.error.message, c.fil) };
  await c.supabase.from("parent_observation_sessions").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", sessionId);
  revalidatePath("/development", "layout");
  return { ok: true, data: { summaryId: res.data.id } };
}

export async function saveParentNotes(summaryId: string, notes: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (notes.length > 3000) return { ok: false, error: "Notes: up to 3000 characters" };
  const { error } = await c.supabase.from("observation_summaries").update({ parent_notes: notes.trim() || null }).eq("id", summaryId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/development", "layout");
  return { ok: true };
}

export async function reopenSession(sessionId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("parent_observation_sessions").update({ status: "in_progress", completed_at: null }).eq("id", sessionId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/development", "layout");
  return { ok: true };
}

export async function deleteSession(sessionId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("parent_observation_sessions").delete().eq("id", sessionId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/development", "layout");
  return { ok: true };
}
