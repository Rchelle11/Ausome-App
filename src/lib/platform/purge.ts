import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Removes every file in `bucket` under `folder/` (one level, as uploads are stored). */
async function removeFolder(svc: SupabaseClient, bucket: string, folder: string) {
  const { data } = await svc.storage.from(bucket).list(folder, { limit: 1000 });
  const paths = (data ?? []).map((f) => `${folder}/${f.name}`);
  for (let i = 0; i < paths.length; i += 100) await svc.storage.from(bucket).remove(paths.slice(i, i + 100)).catch(() => undefined);
}

/**
 * Deletes an account and what it owns, with the service-role client:
 *  - files of children the user owns (rows cascade with the account)
 *  - the professional listing, its credentials, photo and documents (the listing would
 *    otherwise stay behind without an owner and could still be shown to parents)
 *  - finally the auth user, which cascades to public.users and the user's rows.
 * Bookings parents made with the professional keep their history (specialist set to null).
 */
export async function purgeAccount(svc: SupabaseClient, userId: string): Promise<{ ok: boolean }> {
  const { data: kids } = await svc.from("child_profiles").select("id").eq("owner_id", userId);
  const kidIds = (kids ?? []).map((k) => k.id as string);
  const { data: docs } = kidIds.length ? await svc.from("uploaded_documents").select("storage_path").in("child_id", kidIds) : { data: [] };
  const paths = (docs ?? []).map((d) => d.storage_path).filter(Boolean) as string[];
  for (let i = 0; i < paths.length; i += 100) await svc.storage.from("child-documents").remove(paths.slice(i, i + 100)).catch(() => undefined);

  const { data: listing } = await svc.from("specialists").select("id").eq("user_id", userId).maybeSingle();
  if (listing) {
    await removeFolder(svc, "specialist-credentials", listing.id);
    await removeFolder(svc, "specialist-photos", listing.id);
    const { error } = await svc.from("specialists").delete().eq("id", listing.id);
    if (error) return { ok: false };
  }

  const { error } = await svc.auth.admin.deleteUser(userId);
  return { ok: !error };
}
