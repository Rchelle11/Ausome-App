import Link from "next/link";
import { getCommunity } from "@/lib/community/data";
import { LeaveCommunityButton, NameForm, UnblockButton } from "@/components/community/Forms";
import { CommunityShell, JoinScreen } from "../_ui";

export const metadata = { title: "Community settings" };

export default async function CommunitySettingsPage() {
  const { supabase, member, user, profile, t, fil } = await getCommunity();
  if (!member) return <JoinScreen />;
  const [{ data: blocks }, { data: myReports }, { count: postCount }] = await Promise.all([
    supabase.from("community_blocks").select("blocked_id,created_at").eq("blocker_id", user.id).order("created_at", { ascending: false }),
    supabase.from("community_reports").select("id,reason,status,created_at").eq("reporter_id", user.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("community_posts").select("id", { count: "exact", head: true }).eq("author_id", user.id),
  ]);
  const ids = (blocks ?? []).map((b) => b.blocked_id);
  const { data: names } = ids.length ? await supabase.from("community_members").select("user_id,display_name").in("user_id", ids) : { data: [] };
  const name = new Map((names ?? []).map((n) => [n.user_id, n.display_name]));
  const statusLabel = (s: string) => (fil ? { open: "Bukas", actioned: "Inaksyunan", dismissed: "Walang nilabag" } : { open: "Open", actioned: "Action taken", dismissed: "No breach found" })[s as "open"] ?? s;

  return (
    <CommunityShell tab="settings">
      <div className="space-y-4">
        <section className="card space-y-2">
          <h2 className="h2">{fil ? "Pangalan mo sa komunidad" : "Your community name"}</h2>
          <NameForm lang={profile.language} current={member.display_name} />
          <p className="text-xs text-muted">{fil ? "Hindi kailanman ipinapakita ang e-mail mo o ang mga rekord ng anak mo." : "Your e-mail and your child's records are never shown."} {postCount ?? 0} {fil ? "post mo" : "posts by you"}.</p>
        </section>

        <section className="card">
          <h2 className="h2 mb-2">{fil ? "Mga na-block" : "Blocked people"}</h2>
          {ids.length === 0 ? <p className="text-sm text-muted">{fil ? "Wala kang na-block." : "You haven't blocked anyone."}</p> : (
            <ul className="divide-y divide-[#f3eef9]">{ids.map((id) => (
              <li key={id} className="flex items-center justify-between py-2 text-sm"><span>{name.get(id) ?? (fil ? "Dating miyembro" : "Former member")}</span><UnblockButton userId={id} lang={profile.language} /></li>
            ))}</ul>
          )}
          <p className="mt-2 text-xs text-muted">{fil ? "Kapag may na-block ka, hindi na ninyo makikita ang mga post at komento ng isa't isa." : "When you block someone, you won't see each other's posts or comments."}</p>
        </section>

        <section className="card">
          <h2 className="h2 mb-2">{fil ? "Mga report mo" : "Your reports"}</h2>
          {(myReports ?? []).length === 0 ? <p className="text-sm text-muted">{fil ? "Wala ka pang ini-report." : "You haven't reported anything."}</p> : (
            <ul className="space-y-1 text-sm">{myReports!.map((r) => <li key={r.id} className="flex justify-between"><span>{new Date(r.created_at).toLocaleDateString(fil ? "fil-PH" : "en-PH")}</span><span className="text-muted">{statusLabel(r.status)}</span></li>)}</ul>
          )}
        </section>

        <section className="card space-y-2">
          <h2 className="h2">{t.guidelines}</h2>
          <Link href="/community/guidelines" className="btn-soft">{fil ? "Basahin ang mga alituntunin" : "Read the guidelines"}</Link>
        </section>

        <section className="card space-y-2">
          <h2 className="h2">{fil ? "Umalis sa Parent Circle" : "Leave Parent Circle"}</h2>
          <p className="text-sm text-muted">{fil ? "Opsyonal ang Parent Circle. Ang pag-alis ay hindi nakakaapekto sa ibang bahagi ng LittleSteps." : "Parent Circle is optional. Leaving doesn't affect the rest of LittleSteps."}</p>
          <LeaveCommunityButton lang={profile.language} />
        </section>
      </div>
    </CommunityShell>
  );
}
