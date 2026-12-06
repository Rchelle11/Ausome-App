import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getGuideItem, getResources, listGuide } from "@/lib/development/data";
import { SECTIONS } from "@/lib/development/text";
import { Alert } from "@/components/ui";
import { ModuleCard } from "@/components/ui/server";
import { GuideShell, List, ReviewLabel, Sources } from "../../_ui";
import { MarkRead } from "../../_client";

export const metadata = { title: "Development guide" };

type Body = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) notFound();
  const { profile } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const item = await getGuideItem(slug);
  if (!item) notFound();
  const [sources, siblings] = await Promise.all([getResources(item.source_keys), listGuide(item.section)]);
  const b = (item.body[lang] ?? item.body.en ?? {}) as Body;
  const meta = SECTIONS[item.section];
  const idx = siblings.findIndex((s) => s.slug === slug);
  const prev = siblings[idx - 1], next = siblings[idx + 1];

  return (
    <GuideShell lang={lang} emoji={item.emoji} title={fil ? item.title_fil : item.title_en} subtitle={fil ? item.summary_fil : item.summary_en} back={{ href: meta.href, label: meta.title[lang] }}>
      <article className="card space-y-4 leading-relaxed">
        <ReviewLabel lang={lang} status={item.review_status} name={item.reviewer_name} credentials={item.reviewer_credentials} date={item.last_reviewed} />
        {arr(b.paragraphs).map((p, i) => <p key={i}>{p}</p>)}
        {str(b.urgent) && <Alert tone="warn" title={t("Loss of skills", "Pagkawala ng kasanayan")}>{str(b.urgent)}</Alert>}
        {arr(b.key_points).length > 0 && <div><h2 className="h2 mb-2">{t("Key points", "Mahahalagang punto")}</h2><List items={b.key_points} tone="bg-lavender-soft" /></div>}
        {arr(b.points).length > 0 && <List items={b.points} tone="bg-sky" />}

        {item.section === "age_guide" && (
          <>
            <div><h2 className="h2 mb-2">{t("What many children do", "Ano ang ginagawa ng maraming bata")}</h2><List items={b.expected} tone="bg-sage" /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {([["communication", t("Communication", "Komunikasyon")], ["social", t("Social", "Pakikisalamuha")], ["play", t("Play", "Paglalaro")], ["sensory", t("Sensory", "Sensory")]] as const).map(([k, label]) => (
                <div key={k}><h3 className="mb-1 text-sm font-semibold">{label}</h3><List items={b[k]} tone="bg-cream" /></div>
              ))}
            </div>
            <div><h2 className="h2 mb-1">{t("Differences some parents notice", "Mga pagkakaibang napapansin ng ilang magulang")}</h2>
              <p className="mb-2 text-xs text-muted">{t("Noticing one of these doesn't mean autism. It's a reason to keep observing and to ask.", "Hindi ibig sabihin ng autism ang mapansin ang isa rito. Dahilan ito para patuloy na magmasid at magtanong.")}</p><List items={b.differences} tone="bg-pink" /></div>
            <div><h2 className="h2 mb-2">{t("Talk to your pediatrician if…", "Kausapin ang pediatrician kung…")}</h2><List items={b.seek} tone="bg-sky" /></div>
          </>
        )}

        {item.section === "sign_card" && (
          <>
            <p className="text-lg">{str(b.what)}</p>
            <div><h2 className="h2 mb-2">{t("Examples", "Mga halimbawa")}</h2><List items={b.examples} tone="bg-sky" /></div>
            {str(b.remember) && <p className="rounded-2xl bg-sage p-4 text-sm"><span className="font-semibold">{t("Remember", "Tandaan")}: </span>{str(b.remember)}</p>}
          </>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {item.section === "lesson" && <MarkRead slug={slug} lang={lang} />}
          {(item.section === "sign_card" || item.section === "age_guide") && <Link href="/development/questionnaire" className="btn-secondary">{t("Note what you see", "Itala ang nakikita mo")}</Link>}
        </div>
        <Sources lang={lang} items={sources} />
      </article>

      <nav className="mt-4 grid gap-3 sm:grid-cols-2" aria-label={t("More in this section", "Iba pa sa seksyong ito")}>
        {prev ? <ModuleCard href={`/development/learn/${prev.slug}`} icon="←" title={fil ? prev.title_fil : prev.title_en} description={t("Previous", "Nakaraan")} /> : <span />}
        {next && <ModuleCard href={`/development/learn/${next.slug}`} icon={next.emoji} title={fil ? next.title_fil : next.title_en} description={t("Next", "Susunod")} />}
      </nav>
      {item.section === "seek_help" && <ModuleCard className="mt-3" href="/specialists" icon="🩺" tone="bg-sky" title={t("Find a specialist", "Maghanap ng espesyalista")} description={t("Verified professionals and what each can do", "Mga beripikadong propesyonal at ang saklaw nila")} />}
    </GuideShell>
  );
}
