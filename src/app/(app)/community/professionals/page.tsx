import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { getCommunity, PAGE_SIZE, POST_SELECT, type RawPost } from "@/lib/community/data";
import { PROFESSIONS, type Profession } from "@/lib/community/text";
import { Alert } from "@/components/ui";
import { ProApplyForm } from "@/components/community/Forms";
import { CommunityShell, JoinScreen, PostList, pageFrom } from "../_ui";

export const metadata = { title: "Professional Corner" };

export default async function ProfessionalsPage({ searchParams }: { searchParams: Promise<{ page?: string; apply?: string }> }) {
  const { page: rawPage, apply } = await searchParams;
  const { supabase, member, user, profile, t, fil } = await getCommunity();
  if (!member) return <JoinScreen />;
  const page = pageFrom(rawPage);
  const [{ data, count }, { data: pros }, { data: mine }, { data: myRequests }] = await Promise.all([
    supabase.from("community_posts").select(POST_SELECT, { count: "exact" }).eq("post_type", "professional")
      .order("created_at", { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1),
    supabase.from("professional_profiles").select("user_id,profession,bio,member:community_members(display_name)").eq("status", "verified").limit(50),
    supabase.from("professional_profiles").select("profession,bio,status").eq("user_id", user.id).maybeSingle(),
    supabase.from("professional_verifications").select("status,reviewer_notes,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1),
  ]);
  const last = myRequests?.[0];
  const isPro = mine?.status === "verified";

  return (
    <CommunityShell tab="professionals" action={isPro ? (
      <Link href="/community/new?type=professional" className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-lavender px-4 text-sm font-bold text-white shadow-[var(--shadow-soft)] hover:bg-lavender-dark">🩺 {fil ? "Sumulat ng artikulo" : "Write an article"}</Link>
    ) : undefined}>
      <p className="mb-3 text-sm text-muted">{fil
        ? "Mga artikulo at sagot mula sa mga propesyonal na sinuri ng administrator ang lisensya. Pangkalahatang impormasyon ito — hindi pagsusuri sa iyong anak."
        : "Articles and answers from professionals whose licence an administrator has checked. This is general information — not an assessment of your child."}</p>

      {(pros ?? []).length > 0 && (
        <section className="mb-5">
          <h2 className="h2 mb-2">{fil ? "Mga beripikadong propesyonal" : "Verified professionals"}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {(pros ?? []).map((p) => {
              const m = (Array.isArray(p.member) ? p.member[0] : p.member) as { display_name: string } | null;
              return (
                <li key={p.user_id} className="card p-4">
                  <p className="flex items-center gap-1.5 font-semibold">{m?.display_name}<BadgeCheck className="h-4 w-4 text-[#2f5d80]" aria-label={t.verified} /></p>
                  <p className="text-sm text-[#2f5d80]">{PROFESSIONS[p.profession as Profession][profile.language]}</p>
                  {p.bio && <p className="mt-1 line-clamp-3 text-sm text-muted">{p.bio}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mb-5">
        <h2 className="h2 mb-2">{fil ? "Mga artikulo" : "Articles"}</h2>
        <PostList rows={(data ?? []) as unknown as RawPost[]} page={page} total={count} basePath="/community/professionals"
          emptyText={fil ? "Wala pang artikulo mula sa beripikadong propesyonal." : "No articles from verified professionals yet."} />
      </section>

      <section className="card">
        <h2 className="h2">{fil ? "Propesyonal ka ba?" : "Are you a professional?"}</h2>
        {isPro ? <Alert tone="success">✅ {fil ? "Beripikado ka bilang" : "You are verified as"} {PROFESSIONS[mine!.profession as Profession][profile.language]}.</Alert>
          : mine?.status === "pending" ? <Alert tone="info">⏳ {fil ? "Hinihintay ang pagsusuri ng administrator sa iyong credentials." : "An administrator is reviewing your credentials."}</Alert>
          : (
          <>
            {mine?.status === "rejected" && <Alert tone="warn">{fil ? "Hindi naaprubahan ang huling hiling." : "Your last request was not approved."}{last?.reviewer_notes ? ` ${last.reviewer_notes}` : ""}</Alert>}
            {mine?.status === "revoked" && <Alert tone="warn">{fil ? "Binawi ang beripikasyon mo. Puwede kang mag-apply muli." : "Your verification was revoked. You can apply again."}</Alert>}
            <p className="mt-1 text-sm text-muted">{fil
              ? "Speech-language pathologist, occupational therapist, child psychologist, developmental pediatrician, o special education professional? Mag-apply para sa badge. Sinusuri ng administrator ang lisensya mo bago ito ipakita."
              : "Speech-language pathologist, occupational therapist, child psychologist, developmental pediatrician or special education professional? Apply for a badge. An administrator checks your licence before it is shown."}</p>
            {apply ? <div className="mt-4"><ProApplyForm lang={profile.language} userId={user.id} current={mine ? { profession: mine.profession as Profession, bio: mine.bio } : null} /></div>
              : <Link href="/community/professionals?apply=1#apply" id="apply" className="btn-soft mt-3">{fil ? "Mag-apply para sa beripikasyon" : "Apply for verification"}</Link>}
          </>
        )}
      </section>
    </CommunityShell>
  );
}
