"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { childSchema, type ChildInput } from "@/lib/validation";
import { CHILD_COOKIE } from "@/lib/session";
import type { ActionResult } from "./records";
import { siteUrl } from "@/lib/env";

const uuid = z.string().uuid();
const clean = (v: ChildInput) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === "" ? null : x]));

async function setActive(id: string) {
  (await cookies()).set(CHILD_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000, secure: process.env.NODE_ENV === "production" });
}

export async function createChild(input: ChildInput): Promise<ActionResult<{ id: string }>> {
  const parsed = childSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in" };
  const { data, error } = await supabase.from("child_profiles").insert({ ...clean(parsed.data), owner_id: user.id }).select("id").single();
  if (error) {
    if (error.message.includes("CHILD_LIMIT_REACHED")) return { ok: false, error: /plus plan/.test(error.message) ? "You've reached the 10 child profile limit. Your existing children are not affected." : "Want to add another child profile? Upgrade to LittleSteps Plus." };
    return { ok: false, error: error.message };
  }
  await setActive(data.id);
  revalidatePath("/", "layout");
  return { ok: true, data: { id: data.id } };
}

export async function updateChild(id: string, input: ChildInput): Promise<ActionResult> {
  const parsed = childSchema.safeParse(input);
  if (!parsed.success || !uuid.safeParse(id).success) return { ok: false, error: parsed.error?.issues[0].message ?? "Invalid" };
  const supabase = await createClient();
  const { error, count } = await supabase.from("child_profiles").update(clean(parsed.data), { count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  if (!count) return { ok: false, error: "You don't have permission to edit this profile." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setChildPhoto(id: string, path: string | null): Promise<ActionResult> {
  if (!uuid.safeParse(id).success || (path && !path.startsWith(`${id}/`))) return { ok: false, error: "Invalid photo" };
  const supabase = await createClient();
  const { error } = await supabase.from("child_profiles").update({ photo_path: path }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteChild(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid" };
  const supabase = await createClient();
  // remove stored files first (best effort), then the profile (cascades to all records)
  const { data: docs } = await supabase.from("uploaded_documents").select("storage_path").eq("child_id", id);
  if (docs?.length) await supabase.storage.from("child-media").remove(docs.map((d) => d.storage_path));
  const { error, count } = await supabase.from("child_profiles").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  if (!count) return { ok: false, error: "Only the parent who created this profile can delete it." };
  (await cookies()).delete(CHILD_COOKIE);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createDemoChild(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_demo_child");
  if (error) return { ok: false, error: error.message };
  await setActive(data as string);
  revalidatePath("/", "layout");
  return { ok: true };
}

const prefSchema = z.object({
  kind: z.enum(["like", "dislike", "helps"]),
  category: z.string().trim().min(1).max(40),
  value: z.string().trim().min(1, "Enter a value").max(200),
  notes: z.string().trim().max(1000).optional(),
});

export async function addPreference(childId: string, input: z.infer<typeof prefSchema>): Promise<ActionResult> {
  const parsed = prefSchema.safeParse(input);
  if (!parsed.success || !uuid.safeParse(childId).success) return { ok: false, error: parsed.error?.issues[0].message ?? "Invalid" };
  const supabase = await createClient();
  const { error } = await supabase.from("child_preferences").insert({ ...parsed.data, child_id: childId });
  if (error) return { ok: false, error: error.message.includes("row-level") ? "You don't have permission to edit this profile." : error.message };
  revalidatePath(`/children/${childId}`);
  return { ok: true };
}

export async function updatePreference(id: string, value: string): Promise<ActionResult> {
  const v = z.string().trim().min(1).max(200).safeParse(value);
  if (!v.success || !uuid.safeParse(id).success) return { ok: false, error: "Invalid value" };
  const supabase = await createClient();
  const { error } = await supabase.from("child_preferences").update({ value: v.data }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/children", "layout");
  return { ok: true };
}

export async function deletePreference(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid" };
  const supabase = await createClient();
  const { error } = await supabase.from("child_preferences").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/children", "layout");
  return { ok: true };
}

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  role: z.enum(["co_parent", "caregiver", "therapist", "support"]),
  permission_level: z.enum(["view", "edit"]),
  areas: z.array(z.string()).nullable(),
  expires_days: z.coerce.number().int().min(0).max(365),
});

export async function inviteCaregiver(childId: string, input: z.infer<typeof inviteSchema>): Promise<ActionResult<{ link: string }>> {
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success || !uuid.safeParse(childId).success) return { ok: false, error: parsed.error?.issues[0].message ?? "Invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in" };
  const { data, error } = await supabase.from("caregiver_permissions").insert({
    child_id: childId, invited_by: user.id, invited_email: parsed.data.email.toLowerCase(), role: parsed.data.role,
    permission_level: parsed.data.permission_level, areas: parsed.data.areas?.length ? parsed.data.areas : null,
    expires_at: parsed.data.expires_days ? new Date(Date.now() + parsed.data.expires_days * 86400000).toISOString() : null,
  }).select("invite_token").single();
  if (error) return { ok: false, error: error.message.includes("row-level") ? "Only the child's parent can invite caregivers." : error.message };
  revalidatePath(`/children/${childId}`);
  return { ok: true, data: { link: `${siteUrl}/invite/${data.invite_token}` } };
}

export async function revokeCaregiver(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Invalid" };
  const supabase = await createClient();
  const { error } = await supabase.from("caregiver_permissions").update({ status: "revoked" }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function acceptInvitation(token: string): Promise<ActionResult> {
  if (!uuid.safeParse(token).success) return { ok: false, error: "Invalid invitation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) return { ok: false, error: error.message };
  await setActive(data as string);
  revalidatePath("/", "layout");
  return { ok: true };
}
