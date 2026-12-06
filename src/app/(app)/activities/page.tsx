import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n";
import { ModuleCard, PageHeader } from "@/components/ui/server";

export const metadata = { title: "Activities" };

export default async function ActivitiesPage() {
  const { profile } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const d = getDict(lang);
  const items = [
    { href: "/routines", title: d.routines, description: fil ? "Visual na schedule at mga hakbang sa araw." : "Visual schedules and steps for the day.", icon: "🗓️", tone: "bg-sky" },
    { href: "/learning", title: d.learning, description: fil ? "Mga simpleng laro at aktibidad sa bahay." : "Simple games and activities at home.", icon: "🧩", tone: "bg-lavender-soft" },
    { href: "/daily-living", title: d.dailyLiving, description: fil ? "Pagbibihis, paglilinis at iba pang gawain." : "Dressing, washing and other self-care.", icon: "👕", tone: "bg-sage" },
    { href: "/emotions", title: d.emotions, description: fil ? "Pagkilala at pagpapangalan ng damdamin." : "Noticing and naming feelings.", icon: "😊", tone: "bg-pink" },
    { href: "/sensory", title: d.sensory, description: fil ? "Mga aktibidad na pampakalma at pandama." : "Calming and sensory activities.", icon: "🎧", tone: "bg-cream" },
    { href: "/calmsteps", title: d.calmsteps, description: fil ? "Gabay kapag mahirap ang sandali." : "Guidance when a moment is hard.", icon: "💜", tone: "bg-lavender-soft" },
  ];
  return (
    <div>
      <PageHeader title={d.activities} emoji="🧩" subtitle={fil ? "Mga gawain at laro para sa araw-araw." : "Things to do together, every day."} />
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((it) => <ModuleCard key={it.href} href={it.href} title={it.title} description={it.description} icon={it.icon} tone={it.tone} />)}
      </div>
    </div>
  );
}
