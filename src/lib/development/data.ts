import "server-only";
import { getSession } from "@/lib/session";

export type GuideItem = {
  id: string; slug: string; section: "lesson" | "age_guide" | "sign_card" | "seek_help"; position: number; emoji: string;
  title_en: string; title_fil: string; summary_en: string; summary_fil: string; body: Record<string, Record<string, unknown>>;
  age_min_months: number | null; age_max_months: number | null; source_keys: string[];
  review_status: string; reviewer_name: string | null; reviewer_credentials: string | null; last_reviewed: string | null; version: number; updated_at: string;
};
export type Resource = { key: string; title: string; publisher: string; year: number | null; citation: string | null; url: string | null };

const COLS = "id,slug,section,position,emoji,title_en,title_fil,summary_en,summary_fil,age_min_months,age_max_months,source_keys,review_status,reviewer_name,reviewer_credentials,last_reviewed,version,updated_at";

export async function listGuide(section?: GuideItem["section"]) {
  const { supabase } = await getSession();
  let q = supabase.from("developmental_guide_content").select(COLS).eq("status", "published");
  if (section) q = q.eq("section", section);
  const { data } = await q.order("section").order("position");
  return (data ?? []) as Omit<GuideItem, "body">[];
}

export async function getGuideItem(slug: string) {
  const { supabase } = await getSession();
  const { data } = await supabase.from("developmental_guide_content").select(`${COLS},body`).eq("slug", slug).eq("status", "published").maybeSingle();
  return (data ?? null) as GuideItem | null;
}

export async function getResources(keys: string[]) {
  if (!keys.length) return [] as Resource[];
  const { supabase } = await getSession();
  const { data } = await supabase.from("developmental_resources").select("key,title,publisher,year,citation,url").in("key", keys);
  return ((data ?? []) as Resource[]).sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key));
}
