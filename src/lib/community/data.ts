import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/session";
import { communityText, type Profession, type ReactionKind } from "./text";

export const PAGE_SIZE = 15;

export type Member = { user_id: string; display_name: string; status: string; suspended_until: string | null };

/** The signed-in parent's Parent Circle membership (null = has not joined). */
export const getCommunity = cache(async () => {
  const s = await getSession();
  const { data } = await s.supabase.from("community_members")
    .select("user_id,display_name,status,suspended_until").eq("user_id", s.user.id).maybeSingle();
  const member = (data ?? null) as Member | null;
  const { data: plus } = await s.supabase.rpc("community_has_plus");
  const hasPlus = plus === true;
  const suspended = !!member && member.status === "suspended" && (!member.suspended_until || Date.parse(member.suspended_until) > Date.now());
  const lang = s.profile.language;
  return { ...s, member, suspended, hasPlus, lang, fil: lang === "fil", t: communityText(lang), isStaff: ["admin", "manager", "reviewer"].includes(s.appUser.app_role) };
});

export const POST_SELECT =
  "id,title,body,post_type,image_path,status,moderation_note,is_seed,created_at,edited_at,author_id,group_id," +
  "category:community_categories(slug,name_en,name_fil,emoji)," +
  "grp:community_groups(slug,name_en,name_fil,emoji)," +
  "author:community_members(display_name,professional:professional_profiles(profession,status))," +
  "comments:community_comments(count)," +
  "reactions:community_reactions(kind,user_id)";

type Rel<T> = T | T[] | null;
const one = <T,>(v: Rel<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

export type RawPost = {
  id: string; title: string | null; body: string; post_type: "post" | "question" | "professional"; image_path: string | null;
  status: "published" | "pending_review" | "removed"; moderation_note: string | null; is_seed: boolean;
  created_at: string; edited_at: string | null; author_id: string; group_id: string | null;
  category: Rel<{ slug: string; name_en: string; name_fil: string; emoji: string }>;
  grp: Rel<{ slug: string; name_en: string; name_fil: string; emoji: string }>;
  author: Rel<{ display_name: string; professional: Rel<{ profession: Profession; status: string }> }>;
  comments: { count: number }[] | null;
  reactions: { kind: ReactionKind; user_id: string }[] | null;
};

export type Post = ReturnType<typeof normalizePost>;

export type SpecialistLink = { specialistId: string; founding: boolean };

export function normalizePost(p: RawPost, me: string, saved: Set<string>, images: Map<string, string>, links: Map<string, SpecialistLink> = new Map()) {
  const author = one(p.author);
  const pro = one(author?.professional ?? null);
  const counts: Record<ReactionKind, number> = { love: 0, hug: 0, helpful: 0 };
  const mine: ReactionKind[] = [];
  for (const r of p.reactions ?? []) {
    counts[r.kind] += 1;
    if (r.user_id === me) mine.push(r.kind);
  }
  return {
    id: p.id, title: p.title, body: p.body, type: p.post_type, status: p.status, note: p.moderation_note, isSeed: p.is_seed,
    createdAt: p.created_at, editedAt: p.edited_at, authorId: p.author_id, isMine: p.author_id === me,
    authorName: author?.display_name ?? "Member",
    profession: pro?.status === "verified" ? pro.profession : null,
    specialistId: pro?.status === "verified" ? links.get(p.author_id)?.specialistId ?? null : null,
    founding: pro?.status === "verified" ? links.get(p.author_id)?.founding ?? false : false,
    category: one(p.category), group: one(p.grp),
    commentCount: p.comments?.[0]?.count ?? 0, counts, mine, saved: saved.has(p.id),
    imageUrl: p.image_path ? images.get(p.image_path) ?? null : null,
  };
}

/** Turn raw rows into display posts: saved state and short-lived image links. */
export async function hydratePosts(rows: RawPost[]) {
  const { supabase, user } = await getCommunity();
  const ids = rows.map((r) => r.id);
  const paths = rows.map((r) => r.image_path).filter((x): x is string => !!x);
  const authors = [...new Set(rows.map((r) => r.author_id))];
  const [{ data: savedRows }, signed, links] = await Promise.all([
    ids.length ? supabase.from("community_saved_posts").select("post_id").in("post_id", ids) : Promise.resolve({ data: [] as { post_id: string }[] }),
    paths.length ? supabase.storage.from("community-media").createSignedUrls(paths, 3600) : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
    specialistLinks(authors),
  ]);
  const saved = new Set((savedRows ?? []).map((r) => r.post_id));
  const images = new Map<string, string>((signed.data ?? []).filter((s) => s.path && s.signedUrl).map((s) => [s.path as string, s.signedUrl as string]));
  return rows.map((r) => normalizePost(r, user.id, saved, images, links));
}

/** Verified professionals who also have a listed Find a Specialist profile: their badge links there. */
export async function specialistLinks(userIds: string[]): Promise<Map<string, SpecialistLink>> {
  const out = new Map<string, SpecialistLink>();
  if (!userIds.length) return out;
  const { supabase } = await getCommunity();
  const { data } = await supabase.rpc("community_specialist_links", { p_users: userIds.slice(0, 200) });
  for (const r of (data ?? []) as { user_id: string; specialist_id: string; founding: boolean }[]) out.set(r.user_id, { specialistId: r.specialist_id, founding: r.founding });
  return out;
}

export function timeAgo(iso: string, fil: boolean) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  const fmt = (n: number, en: string, tl: string) => (fil ? `${n} ${tl} na ang nakalipas` : `${n}${en} ago`);
  if (s < 60) return fil ? "ngayon lang" : "just now";
  if (s < 3600) return fmt(Math.floor(s / 60), "m", "minuto");
  if (s < 86400) return fmt(Math.floor(s / 3600), "h", "oras");
  if (s < 86400 * 7) return fmt(Math.floor(s / 86400), "d", "araw");
  return new Intl.DateTimeFormat(fil ? "fil-PH" : "en-PH", { dateStyle: "medium" }).format(new Date(iso));
}
