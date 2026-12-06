import Link from "next/link";
import { canEdit, getSession, requireChild } from "@/lib/session";
import { questionsForAge } from "@/lib/development/summary";
import { Alert, Help } from "@/components/ui";
import { ageFromBirthday } from "@/lib/utils";
import { GuideShell } from "../_ui";
import { Questionnaire, StartQuestionnaire, type QItem } from "../_client";
import type { Answer } from "@/lib/development/summary";

export const metadata = { title: "Observation checklist" };

export default async function QuestionnairePage() {
  const { supabase, profile } = await getSession();
  const { child } = await requireChild();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const editable = await canEdit(child, "milestones");
  const back = { href: "/development", label: t("Development guide", "Gabay sa development") };
  const months = ageFromBirthday(child.birthday).months;

  const { data: session } = await supabase.from("parent_observation_sessions").select("id,child_age_months").eq("child_id", child.id).eq("status", "in_progress").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!session) {
    return (
      <GuideShell lang={lang} emoji="📝" title={t("Observation checklist", "Checklist ng obserbasyon")} back={back}>
        <div className="card space-y-3">
          <p>{t(`Questions are chosen for ${child.name}'s age. For each one, choose what you usually see. Add examples if you like — they help the doctor most.`, `Pinili ang mga tanong ayon sa edad ni ${child.name}. Sa bawat isa, piliin ang karaniwan mong nakikita. Magdagdag ng halimbawa kung gusto mo — ito ang pinakamakakatulong sa doktor.`)}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            <li>{t("There are no right or wrong answers, and no score.", "Walang tama o maling sagot, at walang score.")}</li>
            <li>{t("“Not sure” is a perfectly good answer.", "Ayos lang ang sagot na “Hindi sigurado”.")}</li>
            <li>{t("Your answers stay private in your child's records unless you share them.", "Pribado ang mga sagot mo sa records ng anak mo maliban kung ibahagi mo.")}</li>
          </ul>
          {months >= 72 && <Alert tone="info">{t("The guide is written for children up to 6 years. Some questions may still be useful.", "Para sa mga batang hanggang 6 na taon ang gabay. Maaaring makatulong pa rin ang ilang tanong.")}</Alert>}
          {editable ? <StartQuestionnaire lang={lang} childId={child.id} label={t("Start the checklist", "Simulan ang checklist")} />
            : <Alert tone="warn">{t("You need edit access to this child's development records.", "Kailangan mo ng edit access sa development records ng bata.")}</Alert>}
        </div>
      </GuideShell>
    );
  }

  const [{ data: qs }, { data: answers }] = await Promise.all([
    supabase.from("developmental_guide_questions").select("id,key,domain,kind,text_en,text_fil,help_en,help_fil,min_age_months,max_age_months,review_status").eq("active", true).order("position"),
    supabase.from("parent_observation_answers").select("question_id,answer,notes").eq("session_id", session.id),
  ]);
  const items: QItem[] = questionsForAge(qs ?? [], session.child_age_months).map((q) => ({
    id: q.id, key: q.key, domain: q.domain, kind: q.kind, text: fil ? q.text_fil : q.text_en, help: fil ? q.help_fil : q.help_en, reviewed: q.review_status === "approved",
  }));
  const initial = Object.fromEntries((answers ?? []).map((a) => [a.question_id, { answer: a.answer as Answer, notes: a.notes ?? "" }]));

  return (
    <GuideShell lang={lang} emoji="📝" title={t(`Observations for ${child.name}`, `Mga obserbasyon para kay ${child.name}`)}
      subtitle={t(`For age ${Math.floor(session.child_age_months / 12)}y ${session.child_age_months % 12}m. Think about the last month or so.`, `Para sa edad na ${Math.floor(session.child_age_months / 12)}y ${session.child_age_months % 12}m. Isipin ang nakaraang buwan.`)} back={back}>
      <Help className="mb-4" title={t("What do the answers mean?", "Ano ang ibig sabihin ng mga sagot?")}>
        <ul className="list-disc space-y-1 pl-5"><li><b>{t("Yes, consistently", "Oo, palagi")}</b> — {t("you see it most days, in different places.", "nakikita mo halos araw-araw, sa iba't ibang lugar.")}</li>
          <li><b>{t("Sometimes", "Minsan")}</b> — {t("you've seen it, but not often or only in some situations.", "nakita mo na, pero hindi madalas o sa ilang sitwasyon lang.")}</li>
          <li><b>{t("Not yet", "Hindi pa")}</b> — {t("you haven't seen it so far.", "hindi mo pa nakikita.")}</li>
          <li><b>{t("Not sure", "Hindi sigurado")}</b> — {t("it's hard to tell. That's okay.", "mahirap sabihin. Ayos lang iyon.")}</li>
          <li><b>{t("Not applicable", "Hindi angkop")}</b> — {t("the question doesn't fit your child's situation.", "hindi angkop sa sitwasyon ng anak mo.")}</li></ul>
      </Help>
      {editable ? <Questionnaire lang={lang} sessionId={session.id} childId={child.id} items={items} initial={initial} />
        : <Alert tone="warn">{t("You can view but not change these answers.", "Puwede mong tingnan pero hindi baguhin ang mga sagot.")}</Alert>}
      <p className="mt-4 text-xs text-muted"><Link href="/development/summary" className="link">{t("Past summaries", "Mga nakaraang buod")}</Link></p>
    </GuideShell>
  );
}
