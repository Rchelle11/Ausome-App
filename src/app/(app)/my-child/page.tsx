import Link from "next/link";
import { getChildren, getSession, signedUrl } from "@/lib/session";
import { getDict } from "@/lib/i18n";
import { ageFromBirthday } from "@/lib/utils";
import { conditionLabel, INFO_STATUS } from "@/lib/conditions/text";
import { ModuleCard, PageHeader } from "@/components/ui/server";
import { Badge, EmptyState } from "@/components/ui";
import { CategoryCards, StateLegend } from "@/components/development/CategoryCards";

export const metadata = { title: "My Child" };

export default async function MyChildPage() {
  const { supabase, user, profile } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const d = getDict(lang);
  const { active: child, children } = await getChildren();

  if (!child) {
    return (
      <div>
        <PageHeader title={d.myChild} emoji="👶" />
        <EmptyState icon="👶" title={fil ? "Wala pang profile ng bata" : "No child profile yet"}
          hint={fil ? "Gumawa ng profile para makapagsimula." : "Create a profile to get started."}
          action={<Link href="/children/new" className="btn-primary">{fil ? "Magdagdag ng bata" : "Add a child"}</Link>} />
      </div>
    );
  }

  const [photo, { data: conditions }, { data: ms }, { data: obs }] = await Promise.all([
    signedUrl(child.photo_path),
    supabase.from("child_diagnosis_profiles").select("condition,other_label,info_status").eq("child_id", child.id).order("created_at"),
    supabase.from("developmental_milestones").select("category,status").eq("child_id", child.id),
    supabase.from("milestone_observations").select("developmental_milestones(category)").eq("child_id", child.id).limit(1000),
  ]);
  const obsByCategory: Record<string, number> = {};
  for (const o of obs ?? []) {
    const cat = (o.developmental_milestones as unknown as { category?: string } | null)?.category;
    if (cat) obsByCategory[cat] = (obsByCategory[cat] ?? 0) + 1;
  }

  const sections: { title: string; items: { href: string; title: string; description: string; icon: string; tone: string }[] }[] = [
    {
      title: fil ? "Profile at kalusugan" : "Profile & health",
      items: [
        { href: `/children/${child.id}`, title: fil ? "Profile" : "Profile", description: fil ? "Mga detalye, gusto at ayaw, at sino ang may access." : "Details, likes and dislikes, and who has access.", icon: "👶", tone: "bg-pink" },
        { href: `/children/${child.id}?tab=conditions`, title: fil ? "Mga kondisyon" : "Conditions", description: fil ? "Diagnosis, assessment, o mga napansin mo." : "Diagnoses, assessments, or concerns you noticed.", icon: "📋", tone: "bg-lavender-soft" },
        { href: "/sleep-health", title: d.sleepHealth, description: fil ? "Tulog, gamot at kalusugan." : "Sleep, medicines and health.", icon: "🌙", tone: "bg-sky" },
        { href: "/therapy", title: d.therapy, description: fil ? "Mga therapist, layunin at dokumento." : "Therapists, goals and documents.", icon: "🩺", tone: "bg-sage" },
      ],
    },
    {
      title: fil ? "Paglaki at development" : "Growth & development",
      items: [
        { href: "/development", title: d.development, description: fil ? "Mga palatandaan at obserbasyon ayon sa edad." : "Signs and observations by age.", icon: "🌱", tone: "bg-sage" },
        { href: "/milestones", title: d.milestones, description: fil ? "Subaybayan ang mga bagong kasanayan." : "Track new skills.", icon: "🚩", tone: "bg-lavender-soft" },
        { href: "/communication", title: d.communication, description: fil ? "Mga salita at paraan ng pakikipag-usap." : "Words and ways of communicating.", icon: "🗣️", tone: "bg-sky" },
        { href: "/sensory", title: d.sensory, description: fil ? "Ano ang nakakatulong at nakakabigat." : "What helps and what overwhelms.", icon: "🎧", tone: "bg-pink" },
        { href: "/feeding", title: d.feeding, description: fil ? "Mga pagkain at kainan." : "Foods and mealtimes.", icon: "🍽️", tone: "bg-cream" },
      ],
    },
    {
      title: fil ? "Mga tala at report" : "Notes & reports",
      items: [
        { href: "/tracker", title: d.journal, description: fil ? "Araw-araw na tala." : "Everyday notes.", icon: "📝", tone: "bg-lavender-soft" },
        { href: "/reports", title: d.reports, description: fil ? "Buod na puwedeng ibahagi sa propesyonal." : "Summaries you can share with a professional.", icon: "📄", tone: "bg-sky" },
      ],
    },
  ];

  return (
    <div>
      <PageHeader title={fil ? "Tracker" : "Development tracker"} emoji="🌱" mascot="frog" subtitle={children.length > 1 ? (fil ? "Palitan ang bata sa itaas ng menu." : "Switch child from the top of the menu.") : undefined} />
      <Link href={`/children/${child.id}`} className="card-interactive mb-6 flex items-center gap-4 p-4">
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" className="h-16 w-16 rounded-2xl object-cover" />
          : <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-pink text-2xl font-bold text-[#9a4566]">{child.name[0]}</span>}
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold">{child.name}</p>
          <p className="text-sm text-muted">{ageFromBirthday(child.birthday).label}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {child.is_demo && <Badge tone="amber">{fil ? "Demo" : "Demo data"}</Badge>}
            {child.owner_id !== user.id && <Badge tone="sky">{fil ? "Ibinahagi sa iyo" : "Shared with you"}</Badge>}
            {(conditions ?? []).map((c, i) => (
              <Badge key={i} tone={INFO_STATUS[c.info_status]?.tone ?? "gray"}>
                {conditionLabel(c.condition, c.other_label, lang)} · {INFO_STATUS[c.info_status]?.label[lang]}
              </Badge>
            ))}
          </div>
        </div>
      </Link>
      <section className="mb-6" aria-labelledby="areas">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 id="areas" className="h2 whitespace-nowrap">{fil ? "Mga bahagi ng development" : "Development areas"}</h2>
          <StateLegend />
        </div>
        <CategoryCards milestones={ms ?? []} observations={obsByCategory} />
        <p className="mt-2 text-xs text-muted">{fil ? "Bilang lang ito ng mga itinala mo. Hindi ito score, screening o diagnosis." : "These only count what you recorded. They are not a score, screening or diagnosis."}</p>
      </section>
      <div className="space-y-6">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="h2 mb-3">{s.title}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {s.items.map((it) => <ModuleCard key={it.href} href={it.href} title={it.title} description={it.description} icon={it.icon} tone={it.tone} />)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
