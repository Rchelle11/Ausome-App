import Link from "next/link";
import { getChildren, getSession } from "@/lib/session";
import { getGuideItem, getResources } from "@/lib/development/data";
import { ModuleCard } from "@/components/ui/server";
import { GuideShell, List, ReviewLabel, Sources } from "../_ui";

export const metadata = { title: "Prepare for a consultation" };

export default async function Prepare() {
  const { supabase, profile } = await getSession();
  const { active: child } = await getChildren();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const [prep, bring] = await Promise.all([getGuideItem("prepare"), getGuideItem("what-to-bring")]);
  const sources = await getResources([...new Set([...(prep?.source_keys ?? []), ...(bring?.source_keys ?? [])])]);
  const { data: latest } = child ? await supabase.from("observation_summaries").select("id,updated_at").eq("child_id", child.id).order("updated_at", { ascending: false }).limit(1).maybeSingle() : { data: null };
  const body = (x: typeof prep) => (x ? ((x.body[lang] ?? x.body.en) as Record<string, unknown>) : {});
  return (
    <GuideShell lang={lang} emoji="🧳" title={t("Prepare for a consultation", "Maghanda sa konsultasyon")} subtitle={t("A little preparation helps you get the most from the visit.", "Makakatulong ang kaunting paghahanda para sulit ang konsultasyon.")} back={{ href: "/development", label: t("Development guide", "Gabay sa development") }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <ModuleCard href={latest ? `/development/summary/${latest.id}` : "/development/questionnaire"} icon="📝" tone="bg-lavender-soft"
          title={latest ? t("Your latest summary", "Pinakabagong buod mo") : t("Write down what you see", "Itala ang nakikita mo")} description={latest ? t("Download or print it", "I-download o i-print") : t("Use the observation checklist", "Gamitin ang checklist")} />
        <ModuleCard href="/reports" icon="📄" tone="bg-sage" title={t("Progress reports", "Mga progress report")} description={t("From your daily records", "Mula sa araw-araw mong records")} />
        <ModuleCard href="/specialists" icon="🩺" tone="bg-sky" title={t("Find a specialist", "Maghanap ng espesyalista")} description={t("And track appointments", "At subaybayan ang appointments")} />
      </div>
      {[prep, bring].filter(Boolean).map((x) => (
        <article key={x!.id} className="card mt-4 space-y-3">
          <h2 className="h2">{x!.emoji} {fil ? x!.title_fil : x!.title_en}</h2>
          <ReviewLabel lang={lang} status={x!.review_status} name={x!.reviewer_name} credentials={x!.reviewer_credentials} date={x!.last_reviewed} />
          {(body(x).paragraphs as string[] | undefined ?? []).map((p, i) => <p key={i} className="text-sm leading-relaxed">{p}</p>)}
          <List items={body(x).points} tone="bg-cream" />
        </article>
      ))}
      <Sources lang={lang} items={sources} />
      <p className="mt-4 text-sm"><Link href="/development/help" className="link">{t("More: screening, assessment and who to see", "Iba pa: screening, assessment at sino ang lalapitan")} →</Link></p>
    </GuideShell>
  );
}
