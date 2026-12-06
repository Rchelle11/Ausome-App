import Link from "next/link";
import { getCommunity } from "@/lib/community/data";
import { Composer } from "@/components/community/Composer";
import { CommunityShell, JoinScreen } from "../_ui";

export const metadata = { title: "New post" };

export default async function NewPostPage({ searchParams }: { searchParams: Promise<{ type?: string; c?: string; group?: string }> }) {
  const { type, c, group: groupSlug } = await searchParams;
  const { supabase, member, suspended, user, profile, fil, t, hasPlus } = await getCommunity();
  if (!member) return <JoinScreen />;
  const [{ data: categories }, { data: pro }, groupRes] = await Promise.all([
    supabase.from("community_categories").select("id,slug,name_en,name_fil,emoji").order("sort_order"),
    supabase.from("professional_profiles").select("status").eq("user_id", user.id).maybeSingle(),
    groupSlug ? supabase.from("community_groups").select("id,name_en,name_fil").eq("slug", groupSlug).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const group = groupRes.data as { id: string; name_en: string; name_fil: string } | null;
  const isPro = pro?.status === "verified";
  const initialType = type === "question" ? "question" : type === "professional" && isPro ? "professional" : "post";

  return (
    <CommunityShell tab={null}>
      <h2 className="h2 mb-3">{initialType === "question" ? t.askQuestion : t.newPost}</h2>
      {!hasPlus ? (
        <div className="card space-y-2 text-sm">
          <p>{fil ? "Kasama sa LittleSteps Plus ang pag-post sa Parent Circle. Libre pa rin ang pagbasa." : "Posting in Parent Circle is part of LittleSteps Plus. Reading stays free."}</p>
          <Link href="/billing" className="btn-primary">⭐ {fil ? "Tingnan ang Plus" : "See Plus"}</Link>
        </div>
      ) : suspended ? <p className="card text-sm">{fil ? "Naka-pause ang pag-post mo sa ngayon." : "Your posting is paused for now."}</p> : (
        <Composer lang={profile.language} userId={user.id} categories={categories ?? []} initialType={initialType} initialCategory={c} isProfessional={isPro}
          group={group ? { id: group.id, name: fil ? group.name_fil : group.name_en } : null} />
      )}
      <p className="mt-3 text-center text-xs text-muted"><Link className="underline" href="/community/guidelines">{t.guidelines}</Link></p>
    </CommunityShell>
  );
}
