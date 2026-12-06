import Link from "next/link";
import { getChildren, getSession } from "@/lib/session";
import { listGuide } from "@/lib/development/data";
import { AGE_BANDS, NOT_DIAGNOSIS, SECTIONS } from "@/lib/development/text";
import { ageBand } from "@/lib/development/summary";
import { ageFromBirthday, formatDate } from "@/lib/utils";
import { Alert, Help, ProgressIndicator } from "@/components/ui";
import { ModuleCard } from "@/components/ui/server";
import { GuideShell } from "./_ui";
import { ReadProgress, StartQuestionnaire } from "./_client";

export const metadata = { title: "Understanding My Child's Development" };

export default async function DevelopmentHome() {
  const { supabase, profile } = await getSession();
  const { active: child } = await getChildren();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const all = await listGuide();
  const lessons = all.filter((x) => x.section === "lesson").map((x) => x.slug);
  const months = child ? ageFromBirthday(child.birthday).months : null;
  const ageSlug = months != null && months < 72 ? AGE_BANDS[ageBand(months)] : null;
  const ageItem = all.find((x) => x.slug === ageSlug);

  let session: { id: string; status: string } | null = null;
  let answered = 0, total = 0;
  let latest: { id: string; updated_at: string } | null = null;
  if (child) {
    const [{ data: s }, { data: sum }, { data: qs }] = await Promise.all([
      supabase.from("parent_observation_sessions").select("id,status,child_age_months").eq("child_id", child.id).eq("status", "in_progress").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("observation_summaries").select("id,updated_at").eq("child_id", child.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("developmental_guide_questions").select("id,min_age_months,max_age_months").eq("active", true),
    ]);
    session = s; latest = sum;
    const age = s?.child_age_months ?? months ?? 0;
    total = (qs ?? []).filter((q) => age >= q.min_age_months && age < q.max_age_months).length;
    if (s) { const { count } = await supabase.from("parent_observation_answers").select("id", { count: "exact", head: true }).eq("session_id", s.id); answered = count ?? 0; }
  }

  return (
    <GuideShell lang={lang} emoji="🌱" title={t("Understanding My Child's Development", "Pag-unawa sa Development ng Anak Ko")}
      subtitle={t("Learn what to notice, write down what you see, and know when and where to ask for help.", "Alamin kung ano ang papansinin, itala ang nakikita mo, at alamin kung kailan at saan hihingi ng tulong.")}>
      <Alert tone="info">{NOT_DIAGNOSIS[lang]}</Alert>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <section className="card flex flex-col">
          <h2 className="h2">📝 {t("My observations", "Mga obserbasyon ko")}</h2>
          <p className="mt-1 text-sm text-muted">{child ? t(`A short, age-based checklist for ${child.name}. About 5–10 minutes. No scores.`, `Maikling checklist ayon sa edad ni ${child.name}. Mga 5–10 minuto. Walang score.`) : t("Add a child profile to use the checklist.", "Magdagdag ng profile ng bata para magamit ang checklist.")}</p>
          <div className="mt-3 flex-1">{session && <ProgressIndicator value={answered} total={total} label={t("In progress", "Ginagawa pa")} />}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            {!child ? <Link href="/children/new" className="btn-primary">{t("Add child", "Magdagdag ng bata")}</Link>
              : session ? <Link href="/development/questionnaire" className="btn-primary">{t("Continue", "Ituloy")}</Link>
              : <StartQuestionnaire lang={lang} childId={child.id} label={latest ? t("Start a new checklist", "Magsimula ng bago") : t("Start the checklist", "Simulan ang checklist")} />}
            {latest && <Link href={`/development/summary/${latest.id}`} className="btn-secondary">{t("Latest summary", "Pinakabagong buod")}</Link>}
          </div>
          {latest && <p className="mt-2 text-xs text-muted">{t("Last updated", "Huling na-update")} {formatDate(latest.updated_at)} · <Link href="/development/summary" className="link">{t("all summaries", "lahat ng buod")}</Link></p>}
        </section>
        <section className="card flex flex-col">
          <h2 className="h2">📘 {t("Your learning", "Ang pag-aaral mo")}</h2>
          <p className="mt-1 text-sm text-muted">{t("Eight short lessons about autism, in plain language.", "Walong maikling aralin tungkol sa autism, sa simpleng salita.")}</p>
          <div className="mt-3 flex-1"><ReadProgress slugs={lessons} label={t("Lessons read", "Mga nabasang aralin")} lang={lang} /></div>
          <Link href="/development/lessons" className="btn-secondary mt-4 self-start">{t("Go to lessons", "Pumunta sa mga aralin")}</Link>
        </section>
      </div>

      {ageItem && child && (
        <ModuleCard className="mt-4" href={`/development/learn/${ageItem.slug}`} icon={ageItem.emoji} tone="bg-sage"
          title={t(`For ${child.name}'s age: ${ageItem.title_en}`, `Para sa edad ni ${child.name}: ${ageItem.title_fil}`)} description={fil ? ageItem.summary_fil : ageItem.summary_en} />
      )}

      <h2 className="h2 mb-3 mt-6">{t("Explore the guide", "Tuklasin ang gabay")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]).map((k) => (
          <ModuleCard key={k} href={SECTIONS[k].href} icon={SECTIONS[k].emoji} title={SECTIONS[k].title[lang]} description={SECTIONS[k].desc[lang]}
            tone={k === "lesson" ? "bg-lavender-soft" : k === "age_guide" ? "bg-sage" : k === "sign_card" ? "bg-sky" : "bg-pink"} />
        ))}
        <ModuleCard href="/development/prepare" icon="🧳" tone="bg-cream" title={t("Prepare for a consultation", "Maghanda sa konsultasyon")} description={t("What to bring and what to ask", "Ano ang dadalhin at itatanong")} />
        <ModuleCard href="/specialists" icon="🩺" tone="bg-sky" title={t("Find a specialist", "Maghanap ng espesyalista")} description={t("Verified professionals near you", "Mga beripikadong propesyonal malapit sa iyo")} />
      </div>

      <Help className="mt-6" title={t("Noticed your child losing skills?", "Napansin mong nawawalan ng kasanayan ang anak mo?")}>
        <p>{t("If your child stops using words, gestures, play or social skills they used to have, contact your pediatrician promptly. Loss of skills should always be checked soon.", "Kung huminto ang anak mo sa paggamit ng salita, senyas, laro o pakikisalamuha na dati niyang ginagawa, kontakin agad ang pediatrician. Dapat laging masuri agad ang pagkawala ng kasanayan.")}</p>
        <Link href="/development/learn/when-to-talk" className="link mt-2 inline-block">{t("When to talk to your pediatrician", "Kailan kakausapin ang pediatrician")} →</Link>
      </Help>
    </GuideShell>
  );
}
