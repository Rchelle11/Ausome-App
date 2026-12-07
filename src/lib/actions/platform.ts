"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { purgeAccount } from "@/lib/platform/purge";
import type { ActionResult } from "./records";
import { PROSPECT_STATUSES, SUPPORT_CATEGORIES } from "@/lib/platform/text";

const uuid = z.string().uuid();
const NOT_SIGNED_IN = { ok: false as const, error: "Please sign in again." };
const FORBIDDEN = { ok: false as const, error: "You don't have permission to do this." };

async function me() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("users").select("app_role,disabled,email").eq("id", user.id).single();
  return { supabase, user, role: (data?.app_role ?? "parent") as string, disabled: !!data?.disabled, email: data?.email ?? user.email ?? "" };
}
async function admin() {
  const c = await me();
  return c && (c.role === "admin" || c.role === "manager") && !c.disabled ? c : null;
}
function friendly(m: string) {
  if (/SUPPORT_RATE_LIMIT/.test(m)) return "You've sent many requests today. Please wait for a reply before sending more.";
  if (/row-level security|Forbidden|permission denied/i.test(m)) return FORBIDDEN.error;
  if (/check constraint/i.test(m)) return "Please check the fields and try again.";
  return "Something went wrong. Please try again.";
}

// ---------------------------------------------------------------------------
// Support requests
// ---------------------------------------------------------------------------
const supportSchema = z.object({
  category: z.enum(SUPPORT_CATEGORIES),
  subject: z.string().trim().min(3, "Write a short subject").max(160),
  body: z.string().trim().min(5, "Tell us a little more").max(4000),
});

export async function createSupportRequest(input: z.infer<typeof supportSchema>): Promise<ActionResult> {
  const c = await me(); if (!c) return NOT_SIGNED_IN;
  const v = supportSchema.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Please check the form." };
  const { error } = await c.supabase.from("support_requests").insert({ ...v.data, user_id: c.user.id });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/support");
  return { ok: true };
}

export async function adminReplySupport(id: string, status: string, reply: string): Promise<ActionResult> {
  const c = await admin(); if (!c) return FORBIDDEN;
  if (!uuid.safeParse(id).success || !["open", "in_progress", "resolved", "closed"].includes(status) || reply.length > 4000) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("admin_reply_support", { p_request: id, p_status: status, p_reply: reply });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/admin");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Recruitment CRM (admins only; RLS also enforces this)
// ---------------------------------------------------------------------------
const opt = (max: number) => z.string().trim().max(max).optional().transform((s) => (s ? s : null));
const prospectSchema = z.object({
  full_name: z.string().trim().min(2, "Enter a name").max(120),
  profession: opt(80), clinic_name: opt(160), city: opt(80), email: opt(200), phone: opt(40), source: opt(80),
  status: z.enum(PROSPECT_STATUSES),
  founding_candidate: z.boolean(),
  next_follow_up: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((s) => (s ? s : null)),
  notes: opt(4000),
});
export type ProspectInput = z.input<typeof prospectSchema>;

export async function saveProspect(input: ProspectInput, id?: string): Promise<ActionResult> {
  const c = await admin(); if (!c) return FORBIDDEN;
  const v = prospectSchema.safeParse(input);
  if (!v.success) return { ok: false, error: v.error.issues[0]?.message ?? "Please check the form." };
  if (id && !uuid.safeParse(id).success) return { ok: false, error: "Invalid request" };
  const { error } = id
    ? await c.supabase.from("recruitment_prospects").update(v.data).eq("id", id)
    : await c.supabase.from("recruitment_prospects").insert({ ...v.data, owner_id: c.user.id });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/admin");
  return { ok: true };
}

export async function deleteProspect(id: string): Promise<ActionResult> {
  const c = await admin(); if (!c) return FORBIDDEN;
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.from("recruitment_prospects").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/admin");
  return { ok: true };
}

const activitySchema = z.object({ kind: z.enum(["note", "email", "call", "message", "meeting"]), body: z.string().trim().min(1, "Write a note").max(2000) });
export async function addProspectActivity(prospectId: string, input: z.infer<typeof activitySchema>): Promise<ActionResult> {
  const c = await admin(); if (!c) return FORBIDDEN;
  const v = activitySchema.safeParse(input);
  if (!uuid.safeParse(prospectId).success || !v.success) return { ok: false, error: v.success ? "Invalid request" : v.error.issues[0]?.message ?? "Invalid" };
  const { error } = await c.supabase.from("recruitment_activity").insert({ prospect_id: prospectId, actor_id: c.user.id, ...v.data });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/admin");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Founding Professional Program (admin sets; professionals are never charged)
// ---------------------------------------------------------------------------
export async function setFounding(specialistId: string, founding: boolean): Promise<ActionResult> {
  const c = await admin(); if (!c) return FORBIDDEN;
  if (!uuid.safeParse(specialistId).success) return { ok: false, error: "Invalid request" };
  const { error } = await c.supabase.rpc("admin_set_founding", { p_specialist: specialistId, p_founding: founding });
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/admin");
  revalidatePath(`/specialists/${specialistId}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Account deletion
// ---------------------------------------------------------------------------
/**
 * Deletes the signed-in user's account and everything they own (children, records,
 * messages they sent, uploads metadata). Requires typing the account email.
 * Without a service-role key the request is filed with support instead — we never
 * pretend an account was deleted.
 */
export async function deleteMyAccount(confirmEmail: string): Promise<ActionResult<{ mode: "deleted" | "requested" }>> {
  const c = await me(); if (!c) return NOT_SIGNED_IN;
  if (!c.email || confirmEmail.trim().toLowerCase() !== c.email.toLowerCase()) {
    return { ok: false, error: "Type your account email exactly to confirm." };
  }
  if (c.role === "admin" || c.role === "manager") return { ok: false, error: "Admin and manager accounts can't be deleted here. Ask an admin to change the role first." };

  const svc = createAdminClient();
  if (!svc) {
    const { error } = await c.supabase.from("support_requests").insert({
      user_id: c.user.id, category: "account_deletion", subject: "Please delete my account",
      body: "I confirmed account deletion in Settings by typing my email. Please delete my account and all of my data.",
    });
    if (error) return { ok: false, error: friendly(error.message) };
    return { ok: true, data: { mode: "requested" } };
  }

  await c.supabase.rpc("log_event", { p_action: "account.delete", p_child: null, p_details: {} });
  const { ok } = await purgeAccount(svc, c.user.id);
  const error = !ok;
  if (error) return { ok: false, error: "We couldn't delete the account right now. Please try again or contact support." };
  await c.supabase.auth.signOut().catch(() => undefined);
  return { ok: true, data: { mode: "deleted" } };
}

/**
 * Admin: permanently deletes another user's account (parent or professional) and what it owns.
 * The admin types the account email to confirm. Admin accounts are never deleted here:
 * change their role first, so the platform can't lose its last admin by accident.
 */
export async function adminDeleteUser(userId: string, confirmEmail: string): Promise<ActionResult> {
  const c = await admin(); if (!c) return FORBIDDEN;
  if (!uuid.safeParse(userId).success) return { ok: false, error: "Invalid request" };
  if (userId === c.user.id) return { ok: false, error: "You can't delete your own account here." };
  const { data: target } = await c.supabase.from("users").select("id,email,app_role").eq("id", userId).maybeSingle();
  if (!target) return { ok: false, error: "User not found." };
  if (target.app_role === "admin") return { ok: false, error: "Admin accounts can't be deleted. Change the role first." };
  if (target.app_role === "manager" && c.role !== "admin") return { ok: false, error: "Only an admin can delete a manager account." };
  if (!target.email || confirmEmail.trim().toLowerCase() !== String(target.email).toLowerCase()) {
    return { ok: false, error: "Type the user's email exactly to confirm." };
  }
  const svc = createAdminClient();
  if (!svc) return { ok: false, error: "Account deletion isn't set up on this server (missing service key)." };
  await c.supabase.rpc("log_event", { p_action: "admin.user_delete", p_child: null, p_details: { user_id: userId, role: target.app_role } });
  const { ok } = await purgeAccount(svc, userId);
  if (!ok) return { ok: false, error: "We couldn't delete the account right now. Please try again." };
  revalidatePath("/admin");
  revalidatePath("/specialists");
  return { ok: true };
}

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(160),
  name: z.string().trim().min(2, "Enter the person's name").max(80),
  role: z.enum(["parent", "professional", "reviewer", "viewer", "manager", "admin"]),
});

/**
 * Admin: adds a user with a chosen role. LittleSteps emails them an invitation link; they choose
 * their own password (the admin never sets or sees it). Parent and professional roles come from
 * the sign-up rules in the database; reviewer and admin are granted through admin_set_user,
 * which checks again that the caller is an admin.
 */
export async function adminInviteUser(input: z.input<typeof inviteSchema>): Promise<ActionResult<{ link: string | null }>> {
  const c = await admin(); if (!c) return FORBIDDEN;
  const p = inviteSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Invalid values" };
  const svc = createAdminClient();
  if (!svc) return { ok: false, error: "Adding users isn't set up on this server (missing service key)." };
  const { email, name, role } = p.data;
  if ((role === "admin" || role === "manager") && c.role !== "admin") return { ok: false, error: "Only an admin can add admin or manager accounts." };
  const meta = { display_name: name, account_type: role === "professional" ? "professional" : "parent" };
  const redirectTo = `${siteUrl}/auth/callback?next=${encodeURIComponent("/reset-password?welcome=1")}`;
  const sent = await svc.auth.admin.inviteUserByEmail(email, { data: meta, redirectTo });
  const already = (m?: string) => /already|registered|exists/i.test(m ?? "");
  let user = sent.data?.user ?? null;
  let link: string | null = null;
  if (sent.error || !user) {
    if (already(sent.error?.message)) return { ok: false, error: "This email already has an account. Change its role in the list instead." };
    // The email could not be sent (for example the email service limits who it delivers to, or
    // its hourly limit was reached). Make the same one-time invite link without sending an email,
    // so the admin can pass it on directly.
    console.error("invite email failed:", sent.error?.status, sent.error?.message);
    if (sent.error?.status === 401 || sent.error?.status === 403) return { ok: false, error: "The server key for adding users is not valid. Set LITTLESTEPS_SERVICE_KEY in Vercel to this project's service key, redeploy, then try again." };
    const gen = await svc.auth.admin.generateLink({ type: "invite", email, options: { data: meta, redirectTo } });
    if (gen.error || !gen.data?.user) {
      if (already(gen.error?.message)) return { ok: false, error: "This email already has an account. Change its role in the list instead." };
      console.error("invite link failed:", gen.error?.status, gen.error?.message);
      return { ok: false, error: `We couldn't create the invitation${gen.error?.message ? ` (${gen.error.message})` : ""}. Please try again.` };
    }
    user = gen.data.user;
    // Our own link: the token is checked on the server and the session goes into cookies.
    const hashed = gen.data.properties?.hashed_token;
    link = hashed
      ? `${siteUrl}/auth/confirm?token_hash=${encodeURIComponent(hashed)}&type=invite&next=${encodeURIComponent("/reset-password?welcome=1")}`
      : gen.data.properties?.action_link ?? null;
  }
  const data = { user };
  if (role !== "parent" && role !== "professional") {
    const { error: roleErr } = await c.supabase.rpc("admin_set_user", { p_user: data.user.id, p_role: role, p_tier: "free", p_disabled: false });
    if (roleErr) {
      // Never leave an account behind with a role the admin didn't ask for.
      await svc.auth.admin.deleteUser(data.user.id).catch(() => undefined);
      return { ok: false, error: "We couldn't set that role, so the invitation was cancelled." };
    }
  }
  await c.supabase.rpc("log_event", { p_action: "admin.user_invite", p_child: null, p_details: { user_id: data.user.id, role, emailed: !link } });
  revalidatePath("/admin");
  return { ok: true, data: { link } };
}
