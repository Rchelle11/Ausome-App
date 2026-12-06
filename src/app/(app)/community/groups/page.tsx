import Link from "next/link";
import { getCommunity } from "@/lib/community/data";
import { GroupButton } from "@/components/community/Forms";
import { CommunityShell, JoinScreen } from "../_ui";

export const metadata = { title: "Groups" };

export default async function GroupsPage() {
  const { supabase, member, user, profile, t, fil } = await getCommunity();
  if (!member) return <JoinScreen />;
  const [{ data: groups }, { data: stats }, { data: mine }] = await Promise.all([
    supabase.from("community_groups").select("id,slug,name_en,name_fil,description_en,description_fil,emoji,join_policy").order("name_en"),
    supabase.rpc("community_group_stats"),
    supabase.from("community_group_members").select("group_id,status").eq("user_id", user.id),
  ]);
  const stat = new Map(((stats ?? []) as { group_id: string; member_count: number; post_count: number }[]).map((s) => [s.group_id, s]));
  const state = new Map((mine ?? []).map((m) => [m.group_id, m.status as "active" | "pending"]));
  const list = groups ?? [];
  const joined = list.filter((g) => state.get(g.id) === "active");
  const others = list.filter((g) => state.get(g.id) !== "active");

  const Card = ({ g }: { g: (typeof list)[number] }) => {
    const s = stat.get(g.id);
    return (
      <li className="card flex items-center gap-4 p-4">
        <Link href={`/community/groups/${g.slug}`} className="flex min-w-0 flex-1 items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-lavender-soft text-3xl" aria-hidden>{g.emoji}</span>
          <span className="min-w-0">
            <span className="block font-semibold">{fil ? g.name_fil : g.name_en}</span>
            <span className="line-clamp-2 block text-sm text-muted">{fil ? g.description_fil : g.description_en}</span>
            <span className="mt-0.5 block text-xs text-muted">{s?.member_count ?? 0} {t.members} · {s?.post_count ?? 0} {t.posts}{g.join_policy === "request" ? (fil ? " · kailangan ng pag-apruba" : " · approval needed") : ""}</span>
          </span>
        </Link>
        {state.get(g.id) !== "active" && <GroupButton groupId={g.id} state={state.get(g.id) ?? "none"} lang={profile.language} />}
      </li>
    );
  };

  return (
    <CommunityShell tab="groups">
      <p className="mb-3 text-sm text-muted">🔒 {fil ? "Sa bawat grupo, mga miyembro lang ang nakakakita ng mga post." : "In each group, only members can see the posts."}</p>
      {joined.length > 0 && (
        <section className="mb-5">
          <h2 className="h2 mb-2">{fil ? "Mga grupo mo" : "Your groups"}</h2>
          <ul className="space-y-2">{joined.map((g) => <Card key={g.id} g={g} />)}</ul>
        </section>
      )}
      {others.length > 0 && (
        <section>
          <h2 className="h2 mb-2">{fil ? "Tumingin ng ibang grupo" : "Browse groups"}</h2>
          <ul className="space-y-2">{others.map((g) => <Card key={g.id} g={g} />)}</ul>
        </section>
      )}
    </CommunityShell>
  );
}
