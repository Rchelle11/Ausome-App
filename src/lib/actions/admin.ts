"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

async function staff(requireAdmin = false) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("users").select("app_role,disabled").eq("id", user.id).single();
  if (!data || data.disabled) return null;
  // Admin tools: admins and managers. Content tools: also editors (reviewer). Viewers: never.
  if (requireAdmin ? !["admin", "manager"].includes(data.app_role) : !["admin", "manager", "reviewer"].includes(data.app_role)) return null;
  return { supabase, user, role: data.app_role as string };
}
const FORBIDDEN = { ok: false as const, error: "You don't have permission to do this." };
const dbError = (m: string) => ({ ok: false as const, error: m.includes("row-level") || m.includes("Forbidden") ? FORBIDDEN.error : m });

const userSchema = z.object({ id: z.string().uuid(), role: z.enum(["parent", "professional", "reviewer", "viewer", "manager", "admin"]), tier: z.enum(["free", "plus"]), disabled: z.boolean() });
export async function setUser(input: z.infer<typeof userSchema>): Promise<ActionResult> {
  const p = userSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid values" };
  const s = await staff(true);
  if (!s) return FORBIDDEN;
  const { error } = await s.supabase.rpc("admin_set_user", { p_user: p.data.id, p_role: p.data.role, p_tier: p.data.tier, p_disabled: p.data.disabled });
  if (error) return dbError(error.message);
  revalidatePath("/admin");
  return { ok: true };
}

const SECTION_KEYS = ["observe", "factors", "early_signs", "safety", "try", "avoid", "communication", "recovery", "seek_help"] as const;
const contentSchema = z.object({
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9-]+$/, "Slug: lowercase letters, numbers and dashes only"),
  content_type: z.enum(["article", "calm_guide"]),
  category: z.string().trim().min(1).max(40),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().max(400).optional().nullable(),
  body: z.string().max(30000).optional().nullable(),
  sections: z.partialRecord(z.enum(SECTION_KEYS), z.string().max(5000)).optional().nullable(),
  sources: z.array(z.object({ title: z.string().trim().min(1).max(200), url: z.string().url().max(500), publisher: z.string().trim().max(120) })).max(20),
  author: z.string().trim().max(120).optional().nullable(),
  status: z.enum(["draft", "published", "archived"]),
  language: z.enum(["en", "fil"]),
});
export type ContentInput = z.infer<typeof contentSchema>;

export async function saveContent(input: ContentInput, id?: string): Promise<ActionResult> {
  const p = contentSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (p.data.status === "published" && p.data.sources.length === 0) return { ok: false, error: "Published content must list at least one source." };
  const s = await staff(!id);
  if (!s) return FORBIDDEN;
  const values = { ...p.data, body: p.data.content_type === "article" ? p.data.body || null : null, sections: p.data.content_type === "calm_guide" ? p.data.sections ?? {} : null };
  if (id) {
    // Substantive edits create a new version and send approved content back for review.
    const { data: old } = await s.supabase.from("educational_content").select("version,review_status,body,sections,title,summary").eq("id", id).single();
    if (!old) return { ok: false, error: "Not found" };
    const changed = old.body !== values.body || JSON.stringify(old.sections) !== JSON.stringify(values.sections) || old.title !== values.title || old.summary !== (values.summary ?? null);
    const extra = changed ? { version: old.version + 1, review_status: old.review_status === "approved" ? "unreviewed" : old.review_status, reviewer_name: old.review_status === "approved" ? null : undefined, reviewer_credentials: old.review_status === "approved" ? null : undefined } : {};
    const { error } = await s.supabase.from("educational_content").update({ ...values, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)) }).eq("id", id);
    if (error) return dbError(error.message.includes("duplicate") ? "That slug is already used." : error.message);
  } else {
    const { error } = await s.supabase.from("educational_content").insert(values);
    if (error) return dbError(error.message.includes("duplicate") ? "That slug is already used." : error.message);
  }
  revalidatePath("/admin"); revalidatePath("/learn"); revalidatePath("/calmsteps");
  return { ok: true };
}

export async function deleteContent(id: string): Promise<ActionResult> {
  const s = await staff(true);
  if (!s) return FORBIDDEN;
  const { error } = await s.supabase.from("educational_content").delete().eq("id", id);
  if (error) return dbError(error.message);
  revalidatePath("/admin");
  return { ok: true };
}

const reviewSchema = z.object({
  target: z.enum(["content", "activity"]),
  id: z.string().uuid(),
  reviewer_name: z.string().trim().min(3, "Enter the reviewer's full name").max(120),
  reviewer_credentials: z.string().trim().min(2, "Enter the reviewer's professional credentials (e.g. licensed SLP, PRC no.)").max(200),
  decision: z.enum(["approved", "changes_requested", "comment"]),
  comments: z.string().trim().max(4000).optional().nullable(),
  attest: z.literal(true, { message: "Please confirm the reviewer personally reviewed this version." }),
});

/** Professional review workflow. Only reviewers/admins can record a review; every review is stored and audited. */
export async function submitReview(input: z.infer<typeof reviewSchema>): Promise<ActionResult> {
  const p = reviewSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const s = await staff();
  if (!s) return FORBIDDEN;
  const { target, id, reviewer_name, reviewer_credentials, decision, comments } = p.data;
  const table = target === "content" ? "educational_content" : "activity_library";
  const { data: item } = await s.supabase.from(table).select(target === "content" ? "version" : "id").eq("id", id).single();
  if (!item) return { ok: false, error: "Not found" };
  const { error } = await s.supabase.from("content_reviews").insert({
    [target === "content" ? "content_id" : "activity_id"]: id, reviewer_id: s.user.id, reviewer_name, reviewer_credentials, decision, comments: comments || null,
    content_version: target === "content" ? (item as { version: number }).version : null,
  });
  if (error) return dbError(error.message);
  if (decision !== "comment") {
    const today = new Date().toISOString();
    const update = target === "content"
      ? { review_status: decision, ...(decision === "approved" ? { reviewer_name, reviewer_credentials, last_reviewed: today.slice(0, 10) } : {}) }
      : { review_status: decision, ...(decision === "approved" ? { reviewed_by_name: reviewer_name, reviewer_credentials, reviewed_at: today } : {}) };
    const { error: e2 } = await s.supabase.from(table).update(update).eq("id", id);
    if (e2) return dbError(e2.message);
  } else {
    await s.supabase.from(table).update({ review_status: "in_review" }).eq("id", id).in("review_status", ["unreviewed"]);
  }
  revalidatePath("/admin"); revalidatePath("/learn"); revalidatePath("/learning"); revalidatePath("/sensory");
  return { ok: true };
}

const activitySchema = z.object({
  library: z.enum(["sensory", "learning"]),
  category: z.string().trim().min(1).max(40),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).optional().nullable(),
  objective: z.string().trim().max(1000).optional().nullable(),
  materials: z.string().trim().max(1000).optional().nullable(),
  instructions: z.string().trim().max(4000).optional().nullable(),
  duration_min: z.coerce.number().int().min(1).max(240).optional().nullable(),
  age_reference: z.string().trim().max(60).optional().nullable(),
  difficulty: z.enum(["easy", "medium", "challenging"]).optional().nullable(),
  adaptations: z.string().trim().max(2000).optional().nullable(),
  safety_notes: z.string().trim().max(2000).optional().nullable(),
  needs_professional_guidance: z.boolean(),
  is_premium: z.boolean(),
  published: z.boolean(),
});
export type ActivityInput = z.infer<typeof activitySchema>;

export async function saveGlobalActivity(input: ActivityInput, id?: string): Promise<ActionResult> {
  const p = activitySchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const s = await staff(!id);
  if (!s) return FORBIDDEN;
  const values = Object.fromEntries(Object.entries(p.data).map(([k, v]) => [k, v === "" ? null : v]));
  const { error } = id
    ? await s.supabase.from("activity_library").update(values).eq("id", id).is("owner_id", null)
    : await s.supabase.from("activity_library").insert({ ...values, owner_id: null });
  if (error) return dbError(error.message);
  revalidatePath("/admin"); revalidatePath("/learning"); revalidatePath("/sensory");
  return { ok: true };
}

export async function deleteGlobalActivity(id: string): Promise<ActionResult> {
  const s = await staff(true);
  if (!s) return FORBIDDEN;
  const { error } = await s.supabase.from("activity_library").delete().eq("id", id).is("owner_id", null);
  if (error) return dbError(error.message);
  revalidatePath("/admin");
  return { ok: true };
}
