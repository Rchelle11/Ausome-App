import { notFound } from "next/navigation";
import { formatDate } from "@/lib/utils";
import { NOT_DIAGNOSIS } from "@/lib/development/text";
import { SummaryView } from "../../../_summary";
import { PdfDownload } from "../../../_client";
import { loadSummary } from "../../../_load";

export const metadata = { title: "Observation summary — print" };

export default async function PrintSummary({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pdf?: string }> }) {
  const [{ id }, { pdf }] = await Promise.all([params, searchParams]);
  const r = await loadSummary(id);
  if (!r) notFound();
  const { row, child, s, texts, lang } = r;
  const fil = lang === "fil";
  const date = formatDate(row.updated_at);
  return (
    <div className="mx-auto max-w-3xl bg-white p-6 print:p-0">
      <div className="mb-4"><PdfDownload lang={lang} child={child.name} date={date} summary={s} parentNotes={row.parent_notes} autoStart={pdf === "1"} /></div>
      <h1 className="h1">{fil ? "Buod ng obserbasyon sa development" : "Developmental observation summary"}</h1>
      <p className="text-sm text-muted">{child.name} · {fil ? "edad" : "age"} {Math.floor(s.age_months / 12)}y {s.age_months % 12}m · {date}{child.is_demo ? " · DEMO" : ""}</p>
      <p className="mb-4 mt-2 text-xs italic text-muted">{fil ? "Inihanda ng magulang/tagapag-alaga. Mga obserbasyon ito ng magulang." : "Prepared by the parent/caregiver. These are parent observations."} {NOT_DIAGNOSIS[lang]}</p>
      <SummaryView lang={lang} s={s} texts={texts} print />
      {row.parent_notes && <section className="mt-4"><h2 className="h2 mb-1">{fil ? "Tala para sa doktor" : "Notes for the doctor"}</h2><p className="whitespace-pre-line text-sm">{row.parent_notes}</p></section>}
    </div>
  );
}
