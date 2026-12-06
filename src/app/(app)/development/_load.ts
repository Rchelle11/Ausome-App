import "server-only";
import { getChildren, getSession } from "@/lib/session";
import type { Summary } from "@/lib/development/summary";

export async function loadSummary(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { supabase, profile } = await getSession();
  const { data } = await supabase.from("observation_summaries").select("id,session_id,child_id,summary,parent_notes,updated_at,version").eq("id", id).maybeSingle();
  if (!data) return null;
  const { children } = await getChildren();
  const child = children.find((c) => c.id === data.child_id);
  if (!child) return null;
  const { data: qs } = await supabase.from("developmental_guide_questions").select("key,text_en,text_fil");
  const texts = Object.fromEntries((qs ?? []).map((q) => [q.key, profile.language === "fil" ? q.text_fil : q.text_en]));
  return { row: data, child, s: data.summary as Summary, texts, lang: profile.language };
}
