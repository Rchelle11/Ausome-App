"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";
import { SCREEN_REASONS } from "@/lib/community/text";

const id = z.string().uuid();

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("parent_profiles").select("language").eq("user_id", user.id).maybeSingle();
  return { supabase, user, fil: data?.language === "fil" };
}

const NOT_SIGNED_IN = { ok: false as const, error: "Please sign in again." };

function friendly(message: string, fil: boolean): string {
  const m: [RegExp, string, string][] = [
    [/PLUS_REQUIRED/, "Parent Circle is part of LittleSteps Plus. Upgrade to post, comment, react and join groups.", "Kasama sa LittleSteps Plus ang Parent Circle. Mag-upgrade para mag-post, mag-comment, mag-react at sumali sa grupo."],
    [/COMMUNITY_RATE_LIMIT/, "You're posting very quickly. Please wait a little and try again.", "Masyadong mabilis ang pag-post. Maghintay muna sandali at subukang muli."],
    [/COMMUNITY_DUPLICATE/, "You already posted this.", "Nai-post mo na ito."],
    [/PROFESSIONAL_TITLE_NOT_ALLOWED/, "Please don't use professional titles (Dr., SLP, OT, Teacher…) in your name. Verified professionals get a badge instead.", "Huwag gumamit ng propesyonal na titulo (Dr., SLP, OT, Teacher…) sa pangalan. May badge ang mga beripikadong propesyonal."],
    [/PROFESSIONAL_ONLY/, "Only verified professionals can publish in the Professional Corner.", "Mga beripikadong propesyonal lang ang puwedeng mag-publish sa Professional Corner."],
    [/IMAGE_CONSENT_REQUIRED/, "Please confirm the photo consent box.", "Pakikumpirma ang kahon ng pahintulot sa litrato."],
    [/INVALID_IMAGE|INVALID_DOCUMENT/, "That file can't be used. Please upload it again.", "Hindi magagamit ang file na iyan. I-upload ulit."],
    [/row-level security|Forbidden|permission denied/i, "You can't do this here. You may need to join Parent Circle or this group first, or your account may be paused.", "Hindi ito puwede rito. Baka kailangan mo munang sumali sa Parent Circle o sa grupong ito, o naka-pause ang account mo."],
    [/duplicate key/, "Already done.", "Nagawa na."],
  ];
  const screened = /CHAT_SCREENED:(\w+)/.exec(message);
  if (screened) {
    const r = SCREEN_REASONS[screened[1]];
    return fil ? `Hindi naipadala: ${r?.fil ?? "kailangang suriin ang mensahe"}. Paki-edit at subukang muli.`
      : `Not sent: this message ${r?.en ?? "needs a closer look"}. Please edit it and try again.`;
  }
  for (const [re, e, f] of m) if (re.test(message)) return fil ? f : e;
  return message;
}

/** Read free, participate with Plus (also enforced by RLS). */
async function needsPlus(c: NonNullable<Awaited<ReturnType<typeof ctx>>>) {
  const { data } = await c.supabase.rpc("community_has_plus");
  return data !== true;
}
const PLUS = (fil: boolean) => ({ ok: false as const, error: friendly("PLUS_REQUIRED", fil) });

const done = (paths: string[] = []) => {
  revalidatePath("/community", "layout");
  for (const p of paths) revalidatePath(p);
};

// ---------------------------------------------------------------------------
// Membership
// ---------------------------------------------------------------------------
const nameSchema = z.string().trim().min(2, "Name: at least 2 characters").max(40);

export async function joinCommunity(input: { display_name: string; accept: boolean }): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const name = nameSchema.safeParse(input.display_name);
  if (!name.success) return { ok: false, error: name.error.issues[0].message };
  if (input.accept !== true) return { ok: false, error: c.fil ? "Pakibasa at tanggapin ang mga alituntunin." : "Please read and accept the guidelines." };
  const { error } = await c.supabase.from("community_members").insert({ user_id: c.user.id, display_name: name.data, accepted_guidelines_at: new Date().toISOString() });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function updateDisplayName(display_name: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const name = nameSchema.safeParse(display_name);
  if (!name.success) return { ok: false, error: name.error.issues[0].message };
  const { error } = await c.supabase.from("community_members").update({ display_name: name.data }).eq("user_id", c.user.id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

/** Leaving deletes the member's profile, posts, comments, reactions and uploaded images. */
export async function leaveCommunity(): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { data: files } = await c.supabase.storage.from("community-media").list(c.user.id, { limit: 1000 });
  if (files?.length) await c.supabase.storage.from("community-media").remove(files.map((f) => `${c.user.id}/${f.name}`));
  const { error } = await c.supabase.from("community_members").delete().eq("user_id", c.user.id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------
const postSchema = z.object({
  title: z.string().trim().max(160).optional().nullable(),
  body: z.string().trim().min(1, "Please write something").max(5000),
  category_id: id.optional().nullable(),
  group_id: id.optional().nullable(),
  post_type: z.enum(["post", "question", "professional"]),
  image_path: z.string().max(300).optional().nullable(),
  image_consent: z.boolean().optional(),
});

export async function createPost(input: z.infer<typeof postSchema>): Promise<ActionResult<{ id: string; status: string; note: string | null }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = postSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (p.data.image_path && !p.data.image_path.startsWith(`${c.user.id}/`)) return { ok: false, error: friendly("INVALID_IMAGE", c.fil) };
  if (await needsPlus(c)) return PLUS(c.fil);
  if (p.data.post_type === "question" && !p.data.title) return { ok: false, error: c.fil ? "Lagyan ng maikling tanong ang pamagat." : "Please add your question as a short title." };
  const { data, error } = await c.supabase.from("community_posts").insert({
    author_id: c.user.id,
    title: p.data.title || null,
    body: p.data.body,
    category_id: p.data.category_id || null,
    group_id: p.data.group_id || null,
    post_type: p.data.post_type,
    image_path: p.data.image_path || null,
    image_consent: Boolean(p.data.image_path && p.data.image_consent),
  }).select("id,status,moderation_note").single();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true, data: { id: data.id, status: data.status, note: data.moderation_note } };
}

const editSchema = z.object({ title: z.string().trim().max(160).optional().nullable(), body: z.string().trim().min(1).max(5000), category_id: id.optional().nullable() });
export async function updatePost(postId: string, input: z.infer<typeof editSchema>): Promise<ActionResult<{ status: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = editSchema.safeParse(input);
  if (!id.safeParse(postId).success || !p.success) return { ok: false, error: "Invalid input" };
  const { data, error } = await c.supabase.from("community_posts")
    .update({ title: p.data.title || null, body: p.data.body, category_id: p.data.category_id || null })
    .eq("id", postId).eq("author_id", c.user.id).select("status").maybeSingle();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  if (!data) return { ok: false, error: friendly("Forbidden", c.fil) };
  done([`/community/post/${postId}`]);
  return { ok: true, data: { status: data.status } };
}

export async function deletePost(postId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(postId).success) return { ok: false, error: "Invalid input" };
  const { data: post } = await c.supabase.from("community_posts").select("image_path").eq("id", postId).eq("author_id", c.user.id).maybeSingle();
  if (!post) return { ok: false, error: friendly("Forbidden", c.fil) };
  const { error } = await c.supabase.from("community_posts").delete().eq("id", postId).eq("author_id", c.user.id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  if (post.image_path) await c.supabase.storage.from("community-media").remove([post.image_path]);
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------
const commentBody = z.string().trim().min(1, "Please write something").max(3000);

export async function addComment(postId: string, body: string): Promise<ActionResult<{ status: string; note: string | null }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const b = commentBody.safeParse(body);
  if (!id.safeParse(postId).success || !b.success) return { ok: false, error: b.success ? "Invalid input" : b.error.issues[0].message };
  if (await needsPlus(c)) return PLUS(c.fil);
  const { data, error } = await c.supabase.from("community_comments").insert({ post_id: postId, author_id: c.user.id, body: b.data }).select("status,moderation_note").single();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done([`/community/post/${postId}`]);
  return { ok: true, data: { status: data.status, note: data.moderation_note } };
}

export async function updateComment(commentId: string, body: string): Promise<ActionResult<{ status: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const b = commentBody.safeParse(body);
  if (!id.safeParse(commentId).success || !b.success) return { ok: false, error: "Invalid input" };
  const { data, error } = await c.supabase.from("community_comments").update({ body: b.data }).eq("id", commentId).eq("author_id", c.user.id).select("status").maybeSingle();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  if (!data) return { ok: false, error: friendly("Forbidden", c.fil) };
  done();
  return { ok: true, data: { status: data.status } };
}

export async function deleteComment(commentId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(commentId).success) return { ok: false, error: "Invalid input" };
  const { error, count } = await c.supabase.from("community_comments").delete({ count: "exact" }).eq("id", commentId).eq("author_id", c.user.id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  if (!count) return { ok: false, error: friendly("Forbidden", c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Reactions, saving
// ---------------------------------------------------------------------------
const kind = z.enum(["love", "hug", "helpful"]);

export async function toggleReaction(target: { postId?: string; commentId?: string }, k: string): Promise<ActionResult<{ on: boolean }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const kk = kind.safeParse(k);
  const col = target.postId ? "post_id" : "comment_id";
  const targetId = target.postId ?? target.commentId;
  if (!kk.success || !id.safeParse(targetId).success) return { ok: false, error: "Invalid input" };
  const { data: existing } = await c.supabase.from("community_reactions").select("id").eq("user_id", c.user.id).eq(col, targetId!).eq("kind", kk.data).maybeSingle();
  if (existing) {
    const { error } = await c.supabase.from("community_reactions").delete().eq("id", existing.id);
    if (error) return { ok: false, error: friendly(error.message, c.fil) };
    done();
    return { ok: true, data: { on: false } };
  }
  if (await needsPlus(c)) return PLUS(c.fil);
  const { error } = await c.supabase.from("community_reactions").insert({ user_id: c.user.id, [col]: targetId, kind: kk.data });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true, data: { on: true } };
}

export async function toggleSave(postId: string): Promise<ActionResult<{ saved: boolean }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(postId).success) return { ok: false, error: "Invalid input" };
  const { data: existing } = await c.supabase.from("community_saved_posts").select("id").eq("user_id", c.user.id).eq("post_id", postId).maybeSingle();
  const { error } = existing
    ? await c.supabase.from("community_saved_posts").delete().eq("id", existing.id)
    : await c.supabase.from("community_saved_posts").insert({ user_id: c.user.id, post_id: postId });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(["/community/saved"]);
  return { ok: true, data: { saved: !existing } };
}

// ---------------------------------------------------------------------------
// Safety: reporting and blocking
// ---------------------------------------------------------------------------
const reportSchema = z.object({
  postId: id.optional(),
  commentId: id.optional(),
  userId: id.optional(),
  reason: z.enum(["harassment", "discrimination", "medical_advice", "dangerous_treatment", "fake_professional", "child_privacy", "personal_info", "spam", "self_harm", "child_safety", "other"]),
  details: z.string().trim().max(1000).optional(),
});

export async function reportContent(input: z.infer<typeof reportSchema>): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = reportSchema.safeParse(input);
  if (!p.success || !(p.data.postId || p.data.commentId || p.data.userId)) return { ok: false, error: "Invalid report" };
  const { error } = await c.supabase.from("community_reports").insert({
    reporter_id: c.user.id,
    post_id: p.data.commentId ? null : p.data.postId ?? null,
    comment_id: p.data.commentId ?? null,
    reported_user_id: p.data.userId ?? null,
    reason: p.data.reason,
    details: p.data.details || null,
  });
  if (error) {
    if (/duplicate key/.test(error.message)) return { ok: true };
    return { ok: false, error: friendly(error.message, c.fil) };
  }
  return { ok: true };
}

export async function blockUser(userId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(userId).success || userId === c.user.id) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.from("community_blocks").insert({ blocker_id: c.user.id, blocked_id: userId });
  if (error && !/duplicate key/.test(error.message)) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function unblockUser(userId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(userId).success) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.from("community_blocks").delete().eq("blocker_id", c.user.id).eq("blocked_id", userId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------
export async function joinGroup(groupId: string): Promise<ActionResult<{ status: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(groupId).success) return { ok: false, error: "Invalid input" };
  if (await needsPlus(c)) return PLUS(c.fil);
  const { data, error } = await c.supabase.from("community_group_members").insert({ group_id: groupId, user_id: c.user.id }).select("status").single();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true, data: { status: data.status } };
}

export async function leaveGroup(groupId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(groupId).success) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.from("community_group_members").delete().eq("group_id", groupId).eq("user_id", c.user.id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Group chat (every active group member is in it)
// ---------------------------------------------------------------------------
export async function sendGroupMessage(groupId: string, body: string): Promise<ActionResult<{ id: string; created_at: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const text = body.trim();
  if (!id.safeParse(groupId).success || text.length < 1 || text.length > 2000) return { ok: false, error: c.fil ? "Sumulat ng mensahe (hanggang 2000 titik)." : "Write a message (up to 2000 characters)." };
  if (await needsPlus(c)) return PLUS(c.fil);
  const { data, error } = await c.supabase.from("community_group_messages").insert({ group_id: groupId, author_id: c.user.id, body: text }).select("id,created_at").single();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true, data };
}

export async function deleteGroupMessage(messageId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(messageId).success) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.rpc("community_delete_group_message", { p_message: messageId });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

export async function removeGroupMessage(messageId: string, reason: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(messageId).success) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.rpc("community_remove_group_message", { p_message: messageId, p_reason: reason.trim().slice(0, 500) });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

export async function markGroupRead(groupId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(groupId).success) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.rpc("community_mark_group_read", { p_group: groupId });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Professional verification requests
// ---------------------------------------------------------------------------
const proSchema = z.object({
  profession: z.enum(["speech_language_pathologist", "occupational_therapist", "child_psychologist", "developmental_pediatrician", "special_education"]),
  bio: z.string().trim().max(1000).optional(),
  full_name: z.string().trim().min(3, "Enter your full legal name").max(120),
  license_type: z.string().trim().min(2, "Enter your licence or certification").max(120),
  license_number: z.string().trim().min(2, "Enter your licence number").max(60),
  issuing_body: z.string().trim().min(2, "Enter who issued it (e.g. PRC)").max(120),
  document_path: z.string().max(300).optional().nullable(),
  attest: z.literal(true, { message: "Please confirm the information is true." }),
});

export async function applyProfessional(input: z.infer<typeof proSchema>): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = proSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (p.data.document_path && !p.data.document_path.startsWith(`${c.user.id}/`)) return { ok: false, error: friendly("INVALID_DOCUMENT", c.fil) };
  const { data: existing } = await c.supabase.from("professional_profiles").select("id").eq("user_id", c.user.id).maybeSingle();
  let profileId = existing?.id as string | undefined;
  if (profileId) {
    const { error } = await c.supabase.from("professional_profiles").update({ profession: p.data.profession, bio: p.data.bio || null }).eq("id", profileId);
    if (error) return { ok: false, error: friendly(error.message, c.fil) };
  } else {
    const { data, error } = await c.supabase.from("professional_profiles").insert({ user_id: c.user.id, profession: p.data.profession, bio: p.data.bio || null }).select("id").single();
    if (error) return { ok: false, error: friendly(error.message, c.fil) };
    profileId = data.id;
  }
  const { error } = await c.supabase.from("professional_verifications").insert({
    professional_id: profileId, user_id: c.user.id, profession: p.data.profession, full_name: p.data.full_name,
    license_type: p.data.license_type, license_number: p.data.license_number, issuing_body: p.data.issuing_body,
    document_path: p.data.document_path || null,
  });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Moderation (the database checks the moderator's role and logs every action)
// ---------------------------------------------------------------------------
export async function moderate(target: "post" | "comment" | "report", targetId: string, action: "remove" | "restore" | "dismiss", reason: string, reportId?: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(targetId).success || (reportId && !id.safeParse(reportId).success)) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.rpc("community_moderate", { p_target: target, p_id: targetId, p_action: action, p_reason: reason.slice(0, 500) || null, p_report: reportId ?? null });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(["/admin"]);
  return { ok: true };
}

export async function suspendMember(userId: string, days: number, reason: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(userId).success || !Number.isInteger(days) || days < 0 || days > 3650) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.rpc("community_suspend", { p_user: userId, p_days: days, p_reason: reason.slice(0, 500) });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(["/admin"]);
  return { ok: true };
}

export async function reviewProfessional(verificationId: string, approve: boolean, notes: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(verificationId).success) return { ok: false, error: "Invalid input" };
  if (notes.trim().length < 3) return { ok: false, error: "Please note how the credentials were checked (e.g. PRC online verification)." };
  const { error } = await c.supabase.rpc("community_review_professional", { p_verification: verificationId, p_approve: approve, p_notes: notes.slice(0, 1000) });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(["/admin"]);
  return { ok: true };
}

export async function revokeProfessional(userId: string, reason: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(userId).success) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.rpc("community_revoke_professional", { p_user: userId, p_reason: reason.slice(0, 500) });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(["/admin"]);
  return { ok: true };
}

export async function reviewJoin(membershipId: string, approve: boolean): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!id.safeParse(membershipId).success) return { ok: false, error: "Invalid input" };
  const { error } = await c.supabase.rpc("community_review_join", { p_membership: membershipId, p_approve: approve });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(["/admin"]);
  return { ok: true };
}

/** Short-lived link to a credential document (applicant or admin only, enforced by storage RLS). */
export async function credentialDocUrl(path: string): Promise<string | null> {
  const c = await ctx(); if (!c || !path || path.includes("..")) return null;
  const { data } = await c.supabase.storage.from("professional-docs").createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
