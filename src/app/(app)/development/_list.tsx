import Link from "next/link";
import { getChildren, getSession } from "@/lib/session";
import { listGuide } from "@/lib/development/data";
import { AGE_BANDS, SECTIONS, type Section } from "@/lib/development/text";
import { ageBand } from "@/lib/development/summary";
import { ageFromBirthday } from "@/lib/utils";
import { Badge } from "@/components/ui";
import { GuideShell } from "./_ui";
import { ReadBadge, ReadProgress } from "./_client";

export async function SectionList({ section }: { section: Section }) {
  const { profile } = await getSession();
  const { active: child } = await getChildren();
  const lang = profile.language;
  const fil = lang === "fil";
  const items = await listGuide(section);
  const meta = SECTIONS[section];
  const months = child ? ageFromBirthday(child.birthday).months : null;
  const current = section === "age_guide" && months != null && months < 72 ? AGE_BANDS[ageBand(months)] : null;
  return (
    <GuideShell lang={lang} emoji={meta.emoji} title={meta.title[lang]} subtitle={meta.desc[lang]} back={{ href: "/development", label: fil ? "Gabay sa development" : "Development guide" }}>
      {section === "lesson" && <div className="card mb-4"><ReadProgress slugs={items.map((i) => i.slug)} label={fil ? "Mga nabasang aralin" : "Lessons read"} lang={lang} /></div>}
      {section === "age_guide" && <p className="mb-4 text-sm text-muted">{fil ? "Ang bawat bata ay may sariling bilis. Ang mga edad ay tinatayang gabay lang." : "Every child develops at their own pace. Ages are approximate guides."}</p>}
      {section === "sign_card" && <p className="mb-4 text-sm text-muted">{fil ? "Ang mga pagkakaibang ito ay napapansin din sa mga batang hindi autistic. Ang isang senyales lang ay hindi nangangahulugang autism." : "These differences are also seen in children who aren't autistic. One sign on its own does not mean autism."}</p>}
      <ul className={section === "sign_card" ? "grid gap-3 sm:grid-cols-2" : "space-y-3"}>
        {items.map((i, n) => (
          <li key={i.id}>
            <Link href={`/development/learn/${i.slug}`} aria-current={i.slug === current ? "true" : undefined}
              className={`card-interactive group flex items-start gap-3 p-4 ${i.slug === current ? "ring-2 ring-lavender" : ""}`}>
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lavender-soft text-xl">{i.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold">{section === "lesson" && <span className="text-muted">{n + 1}.</span>}{fil ? i.title_fil : i.title_en}
                  {i.slug === current && <Badge tone="lavender">{fil ? `Edad ni ${child?.name}` : `${child?.name}'s age`}</Badge>}
                  {section === "lesson" && <ReadBadge slug={i.slug} lang={lang} />}</span>
                <span className="mt-0.5 block text-sm text-muted">{fil ? i.summary_fil : i.summary_en}</span>
              </span>
              <span aria-hidden className="self-center text-muted transition-transform duration-200 group-hover:translate-x-0.5">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </GuideShell>
  );
}
