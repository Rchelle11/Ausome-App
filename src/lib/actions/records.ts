"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getModule } from "@/lib/modules";
import { buildSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/server";
import { CHILD_COOKIE } from "@/lib/session";
import { errorMessage } from "@/lib/utils";

export type ActionResult<T = unknown> = { ok: true; data?: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function friendly(message: string) {
  if (/row-level security/i.test(message)) return "You don't have permission to change this child's records.";
  return message;
}

/** Create or update a record for any configured module. RLS enforces access. */
export async function saveRecord(moduleKey: string, childId: string, values: Record<string, unknown>, id?: string): Promise<ActionResult> {
  const mod = getModule(moduleKey);
  if (!mod) return { ok: false, error: "Unknown record type" };
  if (!UUID.test(childId) || (id && !UUID.test(id))) return { ok: false, error: "Invalid id" };

  const parsed = buildSchema(mod).safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
  }

  const main: Record<string, unknown> = {};
  const abc: Record<string, unknown> = {};
  for (const f of mod.fields) {
    const v = parsed.data[f.name];
    if (f.type === "file" && v && !(String(v).startsWith(`${childId}/`))) return { ok: false, error: "Invalid file" };
    if (f.related === "abc") abc[f.name] = v;
    else main[f.name] = v;
  }

  const supabase = await createClient();
  try {
    let recordId = id;
    if (id) {
      const { error } = await supabase.from(mod.table).update(main).eq("id", id).eq("child_id", childId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from(mod.table).insert({ ...main, child_id: childId }).select("id").single();
      if (error) throw error;
      recordId = data.id;
    }
    if (mod.key === "behavior" && recordId) {
      const { error } = await supabase.from("abc_observations").upsert(
        { ...abc, behavior_event_id: recordId, child_id: childId, uncertain: Boolean(main.uncertain) },
        { onConflict: "behavior_event_id" },
      );
      if (error) throw error;
    }
    revalidatePath("/", "layout");
    return { ok: true, data: { id: recordId } };
  } catch (e) {
    return { ok: false, error: friendly(errorMessage(e)) };
  }
}

export async function deleteRecord(moduleKey: string, childId: string, id: string): Promise<ActionResult> {
  const mod = getModule(moduleKey);
  if (!mod || !UUID.test(id) || !UUID.test(childId)) return { ok: false, error: "Invalid request" };
  const supabase = await createClient();
  const { error, count } = await supabase.from(mod.table).delete({ count: "exact" }).eq("id", id).eq("child_id", childId);
  if (error) return { ok: false, error: friendly(error.message) };
  if (!count) return { ok: false, error: "Record not found or you don't have permission to delete it." };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Register an uploaded file in uploaded_documents (the upload itself goes straight to private storage). */
export async function registerUpload(childId: string, path: string, fileName: string, mime: string, size: number, category: string): Promise<ActionResult> {
  if (!UUID.test(childId) || !path.startsWith(`${childId}/`)) return { ok: false, error: "Invalid upload" };
  const supabase = await createClient();
  const { error } = await supabase.from("uploaded_documents").insert({
    child_id: childId, storage_path: path, file_name: fileName.slice(0, 200), mime_type: mime.slice(0, 100), size_bytes: size, category: category.slice(0, 50),
  });
  if (error) return { ok: false, error: friendly(error.message) };
  return { ok: true };
}

export async function getSignedUrl(path: string): Promise<string | null> {
  if (!path || path.includes("..")) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("child-media").createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

export async function selectChild(childId: string) {
  if (!UUID.test(childId)) return;
  const store = await cookies();
  store.set(CHILD_COOKIE, childId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365, secure: process.env.NODE_ENV === "production" });
  revalidatePath("/", "layout");
}
