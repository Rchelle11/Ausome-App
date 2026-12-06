"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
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

function friendly(message: string, fil: boolean): string {
  const m: [RegExp, string, string][] = [
    [/PLUS_REQUIRED/, "This is part of LittleSteps Plus. Upgrade to book, message and share records with professionals.", "Kasama ito sa LittleSteps Plus. Mag-upgrade para mag-book, mag-message at magbahagi ng records sa propesyonal."],
    [/NO_RELATIONSHIP/, "You can message a professional after you book, send a request or share records with them.", "Puwede kang mag-message sa propesyonal pagkatapos mag-book, magpadala ng request o magbahagi ng records."],
    [/MESSAGING_NOT_AVAILABLE/, "This professional can't receive messages in LittleSteps yet.", "Hindi pa makakatanggap ng mensahe ang propesyonal na ito sa LittleSteps."],
    [/BLOCKED/, "Messages between you are blocked.", "Naka-block ang mga mensahe sa pagitan ninyo."],
    [/EMPTY_MESSAGE/, "Write a message first.", "Sumulat muna ng mensahe."],
    [/MESSAGE_RATE_LIMIT/, "You're sending messages very quickly. Please wait a minute.", "Mabilis ang pagpapadala mo. Maghintay ng isang minuto."],
    [/INVALID_ATTACHMENT/, "That file can't be attached.", "Hindi maikakabit ang file na iyan."],
    [/CANNOT_REPORT_OWN/, "You can't report your own message.", "Hindi mo puwedeng i-report ang sarili mong mensahe."],
    [/REASON_REQUIRED/, "Write a reason (at least 10 characters). It is saved in the audit log.", "Sumulat ng dahilan (hindi bababa sa 10 letra). Itatala ito sa audit log."],
    [/row-level security|Forbidden|permission denied/i, "You don't have permission to do this.", "Wala kang pahintulot para dito."],
  ];
  for (const [re, e, f] of m) if (re.test(message)) return fil ? f : e;
  return fil ? "May nangyaring mali. Subukan ulit." : "Something went wrong. Please try again.";
}

/** Parent: open with a professional. Professional: pass the parent id. */
export async function openConversation(specialistId: string, parentId?: string, bookingId?: string): Promise<ActionResult<{ id: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(specialistId).success || (parentId && !uuid.safeParse(parentId).success) || (bookingId && !uuid.safeParse(bookingId).success)) return { ok: false, error: "Invalid request" };
  const { data, error } = await c.supabase.rpc("open_conversation", { p_specialist: specialistId, p_parent: parentId ?? null, p_booking: bookingId ?? null });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/messages");
  return { ok: true, data: { id: data as string } };
}

const sendSchema = z.object({
  conversationId: uuid,
  body: z.string().max(4000),
  bookingId: uuid.optional(),
  attachment: z.object({
    path: z.string().max(400), name: z.string().max(200),
    mime: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]), size: z.number().int().min(1).max(10 * 1024 * 1024),
  }).optional(),
});
export async function sendMessage(input: z.input<typeof sendSchema>): Promise<ActionResult<{ id: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = sendSchema.safeParse(input);
  if (!p.success) return { ok: false, error: c.fil ? "Suriin ang mensahe." : "Please check the message." };
  const v = p.data;
  if (v.attachment && !v.attachment.path.startsWith(`${v.conversationId}/`)) return { ok: false, error: friendly("INVALID_ATTACHMENT", c.fil) };
  const { data, error } = await c.supabase.rpc("send_message", {
    p_conversation: v.conversationId, p_body: v.body, p_booking: v.bookingId ?? null,
    p_attachment_path: v.attachment?.path ?? null, p_attachment_name: v.attachment?.name ?? null,
    p_attachment_mime: v.attachment?.mime ?? null, p_attachment_size: v.attachment?.size ?? null,
  });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true, data: { id: data as string } };
}

export async function markConversationRead(conversationId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(conversationId).success) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("mark_conversation_read", { p_conversation: conversationId });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

export async function archiveConversation(conversationId: string, archived: boolean): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(conversationId).success) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("set_conversation_archived", { p_conversation: conversationId, p_archived: archived });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/messages", "layout");
  return { ok: true };
}

export async function deleteMessage(messageId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(messageId).success) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("delete_message", { p_message: messageId });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

const REPORT_REASONS = ["harassment", "spam", "inappropriate", "unsafe_advice", "privacy", "other"] as const;
export async function reportMessage(messageId: string, reason: (typeof REPORT_REASONS)[number], details: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(messageId).success || !REPORT_REASONS.includes(reason) || details.length > 1000) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("report_message", { p_message: messageId, p_reason: reason, p_details: details });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true };
}

export async function blockMessages(userId: string, block: boolean): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(userId).success) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("block_messages", { p_user: userId, p_block: block });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/messages", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Admin: reported messages (reason required, audited)
// ---------------------------------------------------------------------------
export type ReviewedMessage = { message: { id: string; body: string; created_at: string; sender_role: string | null }; context: { body: string; created_at: string; sender_role: string | null }[] };
export async function adminReviewMessageReport(reportId: string, reason: string): Promise<ActionResult<ReviewedMessage>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(reportId).success || reason.length > 500) return { ok: false, error: "Invalid request" };
  const { data, error } = await c.supabase.rpc("admin_review_message_report", { p_report: reportId, p_reason: reason });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true, data: data as ReviewedMessage };
}

export async function adminResolveMessageReport(reportId: string, status: "reviewed" | "actioned" | "dismissed", note: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(reportId).success || !["reviewed", "actioned", "dismissed"].includes(status) || note.length > 1000) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("admin_resolve_message_report", { p_report: reportId, p_status: status, p_note: note });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/admin");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export async function markNotificationsRead(ids: string[] | "all"): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  let q = c.supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", c.user.id).is("read_at", null);
  if (ids !== "all") {
    if (!ids.every((i) => uuid.safeParse(i).success) || ids.length > 200) return { ok: false, error: "Invalid request" };
    q = q.in("id", ids);
  }
  const { error } = await q;
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/", "layout");
  return { ok: true };
}

const prefsSchema = z.object({
  messages: z.boolean(), appointments: z.boolean(), community: z.boolean(), subscription: z.boolean(),
  verification: z.boolean(), reminders: z.boolean(), email_enabled: z.boolean(), email_messages: z.boolean(), email_appointments: z.boolean(),
});
export async function saveNotificationPreferences(input: z.input<typeof prefsSchema>): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = prefsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.from("notification_preferences").upsert({ user_id: c.user.id, ...p.data }, { onConflict: "user_id" });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/settings");
  return { ok: true };
}
