import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Lang } from "@/lib/i18n";

export const CHILD_COOKIE = "ls_child";

export type Child = {
  id: string; owner_id: string; name: string; birthday: string; gender: string | null; photo_path: string | null;
  developmental_history: string | null; reported_diagnosis: string | null; communication_abilities: string | null;
  developmental_goals: string | null; parent_notes: string | null; current_therapies: string | null;
  pediatrician_name: string | null; pediatrician_contact: string | null; is_demo: boolean; archived: boolean;
};

export type AppUser = { id: string; email: string; app_role: string; subscription_tier: string; ai_messages_used: number };
export type ParentProfile = { display_name: string; language: Lang; phone: string | null; timezone: string };

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ data: appUser }, { data: profile }] = await Promise.all([
    supabase.from("users").select("id,email,app_role,subscription_tier,ai_messages_used").eq("id", user.id).single(),
    supabase.from("parent_profiles").select("display_name,language,phone,timezone").eq("user_id", user.id).single(),
  ]);
  return {
    supabase,
    user,
    appUser: (appUser ?? { id: user.id, email: user.email ?? "", app_role: "parent", subscription_tier: "free", ai_messages_used: 0 }) as AppUser,
    profile: (profile ?? { display_name: "", language: "en", phone: null, timezone: "Asia/Manila" }) as ParentProfile,
  };
});

/** All children the user can see (own + shared), plus the currently selected one. */
export const getChildren = cache(async () => {
  const { supabase, user } = await getSession();
  const { data } = await supabase.from("child_profiles").select("*").eq("archived", false).order("created_at");
  const children = (data ?? []) as Child[];
  const store = await cookies();
  const selectedId = store.get(CHILD_COOKIE)?.value;
  const active = children.find((c) => c.id === selectedId) ?? children[0] ?? null;
  return { children, active, isOwner: active ? active.owner_id === user.id : false };
});

/** For pages that require a selected child. */
export async function requireChild() {
  const { children, active, isOwner } = await getChildren();
  if (!active) redirect("/children/new");
  return { child: active, children, isOwner };
}

export async function signedUrl(path?: string | null, expires = 3600) {
  if (!path) return null;
  const { supabase } = await getSession();
  const { data } = await supabase.storage.from("child-media").createSignedUrl(path, expires);
  return data?.signedUrl ?? null;
}

/** Whether the current user may write records in an area for a child. */
export async function canEdit(child: Child, area: string) {
  const { supabase, user } = await getSession();
  if (child.owner_id === user.id) return true;
  const { data } = await supabase.from("caregiver_permissions")
    .select("permission_level,areas,status").eq("child_id", child.id).eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!data || data.permission_level !== "edit") return false;
  return !data.areas || (data.areas as string[]).includes(area);
}

/**
 * The signed-in user's effective plan, checked by the database: Plus counts only while
 * the paid period is active (staff always have access for review).
 */
export const getPlan = cache(async () => {
  const { supabase } = await getSession();
  const { data } = await supabase.rpc("plus_access");
  return { plus: data === true };
});
