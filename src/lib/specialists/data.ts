import "server-only";
import { getSession } from "@/lib/session";

export type Category = {
  id: string; slug: string; position: number; emoji: string; name_en: string; name_fil: string;
  autism_role: "diagnosis" | "assessment" | "screening" | "therapy" | "education"; scope_en: string; scope_fil: string; credential_hint?: string;
};

export type ListingCard = {
  id: string; full_name: string; credentials_suffix: string | null; photo_path: string | null; photo_url: string | null;
  category: Category | null; languages: string[]; focus_areas: string[]; offers_online: boolean; offers_in_person: boolean;
  accepts_app_requests: boolean; is_seed: boolean; city: string | null; region: string | null; clinic: string | null;
  distance_km: number | null; services: string[]; saved: boolean; fee_min: number | null; fee_max: number | null;
};

export const CARD_SELECT =
  "id,full_name,credentials_suffix,photo_path,languages,focus_areas,offers_online,offers_in_person,accepts_app_requests,is_seed,user_id,fee_min,fee_max," +
  "category:specialist_categories(id,slug,position,emoji,name_en,name_fil,autism_role,scope_en,scope_fil)," +
  "clinics:specialist_clinics(name,position,locations:clinic_locations(city,region,is_primary))," +
  "services:specialist_services(service)";

type RawCard = {
  id: string; full_name: string; credentials_suffix: string | null; photo_path: string | null; languages: string[]; focus_areas: string[];
  offers_online: boolean; offers_in_person: boolean; accepts_app_requests: boolean; is_seed: boolean; user_id: string | null;
  fee_min: number | null; fee_max: number | null;
  category: Category | null;
  clinics: { name: string; position: number; locations: { city: string; region: string; is_primary: boolean }[] }[];
  services: { service: string }[];
};

export async function getCategories(): Promise<Category[]> {
  const { supabase } = await getSession();
  const { data } = await supabase.from("specialist_categories").select("id,slug,position,emoji,name_en,name_fil,autism_role,scope_en,scope_fil,credential_hint").order("position");
  return (data ?? []) as Category[];
}

export async function photoUrls(paths: (string | null)[]): Promise<Record<string, string>> {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  if (!list.length) return {};
  const { supabase } = await getSession();
  const { data } = await supabase.storage.from("specialist-photos").createSignedUrls(list, 3600);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

/** Loads directory cards for the given ids, keeping the order (and distances) given. */
export async function loadCards(ids: string[], distances: Record<string, number | null> = {}): Promise<ListingCard[]> {
  if (!ids.length) return [];
  const { supabase, user } = await getSession();
  const [{ data }, { data: favs }] = await Promise.all([
    supabase.from("specialists").select(CARD_SELECT).in("id", ids),
    supabase.from("specialist_favorites").select("specialist_id").eq("user_id", user.id).in("specialist_id", ids),
  ]);
  const rows = (data ?? []) as unknown as RawCard[];
  const urls = await photoUrls(rows.map((r) => r.photo_path));
  const saved = new Set((favs ?? []).map((f) => f.specialist_id));
  const byId = new Map<string, ListingCard>(rows.map((r): [string, ListingCard] => {
    const clinic = [...(r.clinics ?? [])].sort((a, b) => a.position - b.position)[0];
    const loc = clinic?.locations?.find((l) => l.is_primary) ?? clinic?.locations?.[0];
    return [r.id, {
      id: r.id, full_name: r.full_name, credentials_suffix: r.credentials_suffix, photo_path: r.photo_path,
      photo_url: r.photo_path ? urls[r.photo_path] ?? null : null, category: r.category, languages: r.languages ?? [],
      focus_areas: r.focus_areas ?? [], offers_online: r.offers_online, offers_in_person: r.offers_in_person,
      accepts_app_requests: r.accepts_app_requests && !!r.user_id, is_seed: r.is_seed, city: loc?.city ?? null, region: loc?.region ?? null,
      clinic: clinic?.name ?? null, distance_km: distances[r.id] ?? null, services: (r.services ?? []).map((s) => s.service), saved: saved.has(r.id),
      fee_min: r.fee_min, fee_max: r.fee_max,
    }];
  }));
  return ids.map((id) => byId.get(id)).filter((x): x is ListingCard => !!x);
}

export type SearchParams = {
  q?: string; category?: string; concern?: string; region?: string; city?: string; online?: string; inperson?: string;
  lang?: string; available?: string; lat?: string; lng?: string; page?: string;
};
export const PAGE = 12;

export async function searchSpecialists(sp: SearchParams) {
  const { supabase } = await getSession();
  const page = Math.max(0, Number.parseInt(sp.page ?? "0", 10) || 0);
  const lat = sp.lat ? Number(sp.lat) : null;
  const lng = sp.lng ? Number(sp.lng) : null;
  const ok = (n: number | null, lo: number, hi: number) => n != null && Number.isFinite(n) && n >= lo && n <= hi;
  const { data, error } = await supabase.rpc("specialist_search", {
    p_q: sp.q?.trim().slice(0, 80) || null, p_category: sp.category || null, p_concern: sp.concern || null,
    p_region: sp.region || null, p_city: sp.city?.trim().slice(0, 80) || null,
    p_online: sp.online === "1" ? true : null, p_in_person: sp.inperson === "1" ? true : null,
    p_language: sp.lang || null, p_available: sp.available === "1" ? true : null,
    p_lat: ok(lat, -90, 90) ? lat : null, p_lng: ok(lng, -180, 180) ? lng : null, p_limit: PAGE, p_offset: page * PAGE,
  });
  const rows = (data ?? []) as { specialist_id: string; distance_km: number | null; total: number }[];
  const cards = await loadCards(rows.map((r) => r.specialist_id), Object.fromEntries(rows.map((r) => [r.specialist_id, r.distance_km])));
  return { cards, total: Number(rows[0]?.total ?? 0), page, error: error?.message ?? null };
}
