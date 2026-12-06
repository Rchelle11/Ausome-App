"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

const profileSchema = z.object({
  display_name: z.string().trim().min(1, "Please enter your name").max(80),
  language: z.enum(["en", "fil"]),
  phone: z.string().trim().max(30).optional().nullable(),
  timezone: z.string().trim().min(1).max(60),
});

export async function updateProfile(input: z.infer<typeof profileSchema>): Promise<ActionResult> {
  const p = profileSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const { error } = await supabase.from("parent_profiles").update({ ...p.data, phone: p.data.phone || null }).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A caregiver removes their own access to a child shared with them. */
export async function leaveSharedChild(permissionId: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(permissionId).success) return { ok: false, error: "Invalid" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const { error } = await supabase.from("caregiver_permissions").update({ status: "revoked" }).eq("id", permissionId).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

const onboardingSchema = z.object({
  display_name: z.string().trim().min(1, "Please enter your name").max(80),
  phone: z.string().trim().max(30).optional().nullable(),
  language: z.enum(["en", "fil"]),
});

/** Parent onboarding: confirm the basics, then add the first child. */
export async function completeParentOnboarding(input: z.infer<typeof onboardingSchema>): Promise<ActionResult<{ next: string }>> {
  const p = onboardingSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const { data: me } = await supabase.from("users").select("app_role").eq("id", user.id).single();
  if (me?.app_role !== "parent") return { ok: false, error: "This step is for parent accounts." };
  const { error } = await supabase.from("parent_profiles")
    .update({ display_name: p.data.display_name, phone: p.data.phone || null, language: p.data.language, onboarding_completed: true }).eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  const { count } = await supabase.from("child_profiles").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
  revalidatePath("/", "layout");
  return { ok: true, data: { next: (count ?? 0) > 0 ? "/parent/dashboard" : "/children/new?welcome=1" } };
}
