import Link from "next/link";
import { getCommunity, PAGE_SIZE, POST_SELECT, type RawPost } from "@/lib/community/data";
import { cn } from "@/lib/utils";
import { CommunityShell, JoinScreen, NewPostButtons, PostList, pageFrom } from "./_ui";

export const metadata = { title: "Parent Circle" };

export default async function CommunityFeed({ searchParams }: { searchParams: Promise<{ c?: string; page?: string }> }) {
  const { c: cat, page: rawPage } = await searchParams;
  const { supabase, member, t, fil } = await getCommunity();
  if (!member) return <JoinScreen />;
  const page = pageFrom(rawPage);

  const { data: categories } = await supabase.from("community_categories").select("id,slug,name_en,name_fil,emoji").order("sort_order");
  const active = (categories ?? []).find((x) => x.slug === cat) ?? null;
  // Main feed: public posts (group posts stay inside their groups); newest first
  let q = supabase.from("community_posts").select(POST_SELECT, { count: "exact" }).is("group_id", null).neq("post_type", "professional");
  if (active) q = q.eq("category_id", active.id);
  const { data, count } = await q.order("created_at", { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  // Featured: the liveliest recent conversations (most comments and reactions in the last 30 days)
  type Lively = { id: string; title: string | null; body: string; category: { emoji: string } | null; comments: { count: number }[]; reactions: unknown[] };
  const { data: recent } = !active && page === 0
    ? await supabase.from("community_posts").select("id,title,body,category:community_categories(emoji),comments:community_comments(count),reactions:community_reactions(kind)")
        .is("group_id", null).neq("post_type", "professional").eq("status", "published").gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString()).limit(40)
    : { data: [] };
  const featured = ((recent ?? []) as unknown as Lively[])
    .map((p) => ({ ...p, score: (p.comments?.[0]?.count ?? 0) + (p.reactions?.length ?? 0) }))
    .filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 2);

  return (
    <CommunityShell tab="feed" action={<NewPostButtons fil={fil} t={t} query={active ? `?c=${active.slug}` : ""} />}>
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={fil ? "Mga kategorya" : "Categories"}>
        <Link href="/community" role="tab" aria-selected={!active} className={cn("flex min-h-10 items-center whitespace-nowrap rounded-full px-4 text-sm font-bold shadow-[var(--shadow-soft)] transition active:scale-95", !active ? "bg-lavender-strong text-white" : "bg-white hover:bg-lavender-soft")}>✨ {t.all}</Link>
        {(categories ?? []).map((x) => (
          <Link key={x.id} href={`/community?c=${x.slug}`} role="tab" aria-selected={active?.id === x.id}
            className={cn("flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold shadow-[var(--shadow-soft)] transition active:scale-95", active?.id === x.id ? "bg-lavender-strong text-white" : "bg-white hover:bg-lavender-soft")}>
            {x.emoji} {fil ? x.name_fil : x.name_en}
          </Link>
        ))}
      </div>
      {featured.length > 0 && (
        <section className="mb-4" aria-labelledby="featured">
          <h2 id="featured" className="mb-2 text-sm font-extrabold text-lavender-dark">🌟 {fil ? "Mainit na usapan" : "Featured discussions"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {featured.map((p) => (
              <Link key={p.id} href={`/community/post/${p.id}`} className="card-interactive flex flex-col gap-1 bg-gradient-to-br from-cream to-white p-4">
                <span className="text-2xl" aria-hidden>{p.category?.emoji ?? "💬"}</span>
                <span className="line-clamp-2 font-extrabold leading-snug">{p.title || p.body}</span>
                <span className="text-xs text-muted">💬 {p.comments?.[0]?.count ?? 0} · 💜 {p.reactions?.length ?? 0}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <p className="mb-3 text-xs text-muted">{t.latest}</p>
      <PostList rows={(data ?? []) as unknown as RawPost[]} page={page} total={count} categories={categories ?? []}
        basePath={active ? `/community?c=${active.slug}` : "/community"} emptyText={t.emptyFeed} />
    </CommunityShell>
  );
}
