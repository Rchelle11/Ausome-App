import Link from "next/link";
import { notFound } from "next/navigation";
import { canEdit } from "@/lib/session";
import { formatDate } from "@/lib/utils";
import { ModuleCard } from "@/components/ui/server";
import { GuideShell } from "../../_ui";
import { loadSummary } from "../../_load";
import { SummaryView } from "../../_summary";
import { ParentNotes, SummaryActions } from "../../_client";

export const metadata = { title: "Observation summary" };

export default async function SummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await loadSummary(id);
  if (!r) notFound();
  const { row, child, s, texts, lang } = r;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const editable = await canEdit(child, "milestones");
  return (
    <GuideShell lang={lang} emoji="🗂️" title={t("Observation summary", "Buod ng obserbasyon")} subtitle={`${child.name} · ${formatDate(row.updated_at)}`} back={{ href: "/development/summary", label: t("All summaries", "Lahat ng buod") }}>
      <div className="mb-4"><SummaryActions lang={lang} sessionId={row.session_id} summaryId={row.id} editable={editable} /></div>
      <SummaryView lang={lang} s={s} texts={texts} />
      <section className="card mt-4"><ParentNotes lang={lang} summaryId={row.id} initial={row.parent_notes ?? ""} editable={editable} /></section>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <ModuleCard href="/development/prepare" icon="🧳" tone="bg-cream" title={t("Prepare for the visit", "Maghanda sa konsultasyon")} description={t("Checklist of what to bring and ask", "Checklist ng dadalhin at itatanong")} />
        <ModuleCard href="/specialists" icon="🩺" tone="bg-sky" title={t("Find a specialist", "Maghanap ng espesyalista")} description={t("Verified professionals and what each can do", "Mga beripikadong propesyonal at ang saklaw nila")} />
      </div>
      <p className="mt-4 text-xs text-muted">{t("You can share this summary with a professional from", "Puwede mong ibahagi ang buod na ito sa propesyonal mula sa")} <Link href="/specialists/sharing" className="link">{t("Record sharing", "Pag-share ng record")}</Link>.</p>
    </GuideShell>
  );
}
