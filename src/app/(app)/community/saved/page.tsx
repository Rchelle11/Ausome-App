import { getCommunity, PAGE_SIZE, POST_SELECT, type RawPost } from "@/lib/community/data";
import { CommunityShell, JoinScreen, PostList, pageFrom } from "../_ui";

export const metadata = { title: "Saved posts" };

export default async function SavedPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: rawPage } = await searchParams;
  const { supabase, member, t } = await getCommunity();
  if (!member) return <JoinScreen />;
  const page = pageFrom(rawPage);
  const { data: saved, count } = await supabase.from("community_saved_posts").select("post_id", { count: "exact" })
    .order("created_at", { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  const ids = (saved ?? []).map((s) => s.post_id);
  const { data } = ids.length ? await supabase.from("community_posts").select(POST_SELECT).in("id", ids) : { data: [] };
  const order = new Map(ids.map((id, i) => [id, i]));
  const rows = ((data ?? []) as unknown as RawPost[]).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return (
    <CommunityShell tab="saved">
      <PostList rows={rows} page={page} total={count} basePath="/community/saved" emptyText={t.emptySaved} />
    </CommunityShell>
  );
}
