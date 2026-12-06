import Link from "next/link";
import { notFound } from "next/navigation";
import { getCommunity, PAGE_SIZE, POST_SELECT, type RawPost } from "@/lib/community/data";
import { GroupButton } from "@/components/community/Forms";
import { EmptyState } from "@/components/ui";
import { CommunityShell, JoinScreen, NewPostButtons, PostList, pageFrom } from "../../_ui";

export const metadata = { title: "Group" };

export default async function GroupPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params;
  const { page: rawPage } = await searchParams;
  const { supabase, member, user, profile, t, fil, suspended } = await getCommunity();
  if (!member) return <JoinScreen />;
  const { data: group } = await supabase.from("community_groups").select("id,slug,name_en,name_fil,description_en,description_fil,emoji,join_policy").eq("slug", slug).maybeSingle();
  if (!group) notFound();
  const page = pageFrom(rawPage);
  const [{ data: mine }, { data: stats }, { data: categories }] = await Promise.all([
    supabase.from("community_group_members").select("status").eq("group_id", group.id).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("community_group_stats"),
    supabase.from("community_categories").select("id,slug,name_en,name_fil,emoji").order("sort_order"),
  ]);
  const state = (mine?.status as "active" | "pending" | undefined) ?? "none";
  const s = ((stats ?? []) as { group_id: string; member_count: number }[]).find((x) => x.group_id === group.id);
  const { data, count } = state === "active"
    ? await supabase.from("community_posts").select(POST_SELECT, { count: "exact" }).eq("group_id", group.id)
        .order("created_at", { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    : { data: [], count: 0 };

  return (
    <CommunityShell tab="groups">
      <Link href="/community/groups" className="btn-ghost mb-2 -ml-3">← {t.groups}</Link>
      <section className="card mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-lavender-soft text-4xl" aria-hidden>{group.emoji}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{fil ? group.name_fil : group.name_en}</h2>
          <p className="text-sm text-muted">{fil ? group.description_fil : group.description_en}</p>
          <p className="mt-1 text-xs text-muted">{s?.member_count ?? 0} {t.members} · 🔒 {t.groupPrivate}</p>
        </div>
        <GroupButton groupId={group.id} state={state} lang={profile.language} />
      </section>
      {state === "active" ? (
        <>
          {!suspended && <div className="mb-4"><NewPostButtons fil={fil} t={t} query={`?group=${group.slug}`} /></div>}
          <PostList rows={(data ?? []) as unknown as RawPost[]} page={page} total={count} categories={categories ?? []}
            basePath={`/community/groups/${group.slug}`} emptyText={t.emptyFeed} />
        </>
      ) : <EmptyState icon="🔒" title={t.joinToSee} />}
    </CommunityShell>
  );
}
