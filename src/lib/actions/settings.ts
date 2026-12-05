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
