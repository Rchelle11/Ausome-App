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

  return (
    <CommunityShell tab="feed" action={<NewPostButtons fil={fil} t={t} query={active ? `?c=${active.slug}` : ""} />}>
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label={fil ? "Mga kategorya" : "Categories"}>
        <Link href="/community" role="tab" aria-selected={!active} className={cn("whitespace-nowrap rounded-full px-3.5 py-2 text-sm", !active ? "bg-ink text-white" : "bg-white hover:bg-lavender-soft")}>{t.all}</Link>
        {(categories ?? []).map((x) => (
          <Link key={x.id} href={`/community?c=${x.slug}`} role="tab" aria-selected={active?.id === x.id}
            className={cn("whitespace-nowrap rounded-full px-3.5 py-2 text-sm", active?.id === x.id ? "bg-ink text-white" : "bg-white hover:bg-lavender-soft")}>
            {x.emoji} {fil ? x.name_fil : x.name_en}
          </Link>
        ))}
      </div>
      <p className="mb-3 text-xs text-muted">{t.latest}</p>
      <PostList rows={(data ?? []) as unknown as RawPost[]} page={page} total={count} categories={categories ?? []}
        basePath={active ? `/community?c=${active.slug}` : "/community"} emptyText={t.emptyFeed} />
    </CommunityShell>
  );
}
