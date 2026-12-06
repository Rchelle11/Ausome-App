import { Alert } from "@/components/ui";
import { getCommunity, PAGE_SIZE, POST_SELECT, type RawPost } from "@/lib/community/data";
import { CommunityShell, JoinScreen, PostList, pageFrom } from "../_ui";
import Link from "next/link";

export const metadata = { title: "Ask the community" };

export default async function QuestionsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: rawPage } = await searchParams;
  const { supabase, member, t, fil } = await getCommunity();
  if (!member) return <JoinScreen />;
  const page = pageFrom(rawPage);
  const { data, count } = await supabase.from("community_posts").select(POST_SELECT, { count: "exact" })
    .eq("post_type", "question").is("group_id", null)
    .order("created_at", { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  return (
    <CommunityShell tab="questions" action={
      <Link href="/community/new?type=question" className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-lavender px-4 text-sm font-bold text-white shadow-[var(--shadow-soft)] hover:bg-lavender-dark">❓ {fil ? "Magtanong sa komunidad" : "Ask the community"}</Link>
    }>
      <div className="mb-3"><Alert tone="info">💬 {t.personalExperience}</Alert></div>
      <PostList rows={(data ?? []) as unknown as RawPost[]} page={page} total={count} basePath="/community/questions"
        emptyText={fil ? "Wala pang tanong. Ikaw na ang unang magtanong!" : "No questions yet. Be the first to ask!"} />
    </CommunityShell>
  );
}
