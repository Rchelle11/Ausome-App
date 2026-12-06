"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Download, Printer } from "lucide-react";
import { Button, ConfirmButton, ProgressIndicator, useToast } from "@/components/ui";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { clearAnswer, completeSession, deleteSession, reopenSession, saveAnswer, saveParentNotes, startSession } from "@/lib/actions/development";
import { ANSWERS, DOMAINS, NEXT_STEPS, REGRESSION_ALERT, SAFE_STATEMENT, answerLabel } from "@/lib/development/text";
import type { Answer, Summary } from "@/lib/development/summary";

// ---------------------------------------------------------------------------
// Lesson progress (kept on this device only)
// ---------------------------------------------------------------------------
const KEY = "ls_guide_read";
const readSet = (): Set<string> => {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]); } catch { return new Set(); }
};

export function MarkRead({ slug, lang }: { slug: string; lang: Lang }) {
  const fil = lang === "fil";
  const [done, setDone] = useState(false);
  useEffect(() => setDone(readSet().has(slug)), [slug]);
  return (
    <Button variant={done ? "tertiary" : "secondary"} aria-pressed={done} onClick={() => {
      const s = readSet(); if (done) s.delete(slug); else s.add(slug);
      localStorage.setItem(KEY, JSON.stringify([...s])); setDone(!done);
    }}>
      <CheckCircle2 className="h-4 w-4" aria-hidden />{done ? (fil ? "Nabasa na" : "Read") : (fil ? "Markahang nabasa" : "Mark as read")}
    </Button>
  );
}

export function ReadProgress({ slugs, label, lang }: { slugs: string[]; label: string; lang: Lang }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => { const s = readSet(); setN(slugs.filter((x) => s.has(x)).length); }, [slugs]);
  if (n === null) return null;
  return <div><ProgressIndicator value={n} total={slugs.length} label={label} /><p className="mt-1 text-[11px] text-muted">{lang === "fil" ? "Naka-save sa device na ito" : "Saved on this device"}</p></div>;
}

export function ReadBadge({ slug, lang }: { slug: string; lang: Lang }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(readSet().has(slug)), [slug]);
  return on ? <span className="pill bg-sage text-green-900">✓ {lang === "fil" ? "Nabasa" : "Read"}</span> : null;
}

// ---------------------------------------------------------------------------
// Questionnaire
// ---------------------------------------------------------------------------
export type QItem = { id: string; key: string; domain: string; kind: string; text: string; help: string; reviewed: boolean };
type Saved = Record<string, { answer: Answer; notes: string }>;

export function StartQuestionnaire({ lang, childId, label }: { lang: Lang; childId: string; label?: string }) {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button loading={pending} onClick={() => start(async () => {
      const r = await startSession(childId);
      if (!r.ok) { toast(r.error, "error"); return; }
      router.push("/development/questionnaire");
    })}>{label ?? (lang === "fil" ? "Simulan" : "Start")}</Button>
  );
}

export function Questionnaire({ lang, sessionId, childId, items, initial }: { lang: Lang; sessionId: string; childId: string; items: QItem[]; initial: Saved }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const router = useRouter();
  const [saved, setSaved] = useState<Saved>(initial);
  const [status, setStatus] = useState<Record<string, "saving" | "saved" | "error">>({});
  const [finishing, setFinishing] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const answered = items.filter((q) => saved[q.id]).length;
  const firstOpen = useMemo(() => items.find((q) => !initial[q.id])?.id, [items, initial]);

  useEffect(() => {
    if (firstOpen && Object.keys(initial).length) document.getElementById(`q-${firstOpen}`)?.scrollIntoView({ block: "center" });
  }, [firstOpen, initial]);

  async function persist(qid: string, answer: Answer, notes: string) {
    setStatus((s) => ({ ...s, [qid]: "saving" }));
    const r = await saveAnswer({ session_id: sessionId, child_id: childId, question_id: qid, answer, notes });
    setStatus((s) => ({ ...s, [qid]: r.ok ? "saved" : "error" }));
    if (!r.ok) toast(r.error, "error");
  }

  return (
    <div>
      <div className="sticky top-14 z-20 -mx-1 mb-4 rounded-2xl border border-line bg-white/95 p-3 shadow-[var(--shadow-soft)] backdrop-blur lg:top-2">
        <ProgressIndicator value={answered} total={items.length} label={t("Questions answered", "Mga nasagot")} />
        <p className="mt-1 text-xs text-muted">{t("Answers save automatically. You can stop and come back any time.", "Awtomatikong nase-save ang sagot. Puwedeng huminto at bumalik anumang oras.")}</p>
      </div>
      <ol className="space-y-4">
        {items.map((q, i) => {
          const cur = saved[q.id];
          const st = status[q.id];
          return (
            <li key={q.id} id={`q-${q.id}`} className={cn("card scroll-mt-40", q.kind === "regression" && "border-amber-200 bg-amber-50/40")}>
              <fieldset>
                <legend className="w-full">
                  <span className="text-xs font-medium text-muted">{i + 1}. {DOMAINS[q.domain]?.[lang] ?? q.domain}</span>
                  <span className="mt-1 block font-semibold">{q.text}</span>
                </legend>
                {q.help && <p className="mt-1 text-sm text-muted">{q.help}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {ANSWERS.map((a) => (
                    <label key={a.key} className={cn("chip min-h-11 px-4 text-sm", cur?.answer === a.key && "border-lavender bg-lavender-soft font-semibold text-lavender-dark")}>
                      <input type="radio" className="sr-only" name={`a-${q.id}`} value={a.key} checked={cur?.answer === a.key}
                        onChange={() => { const notes = cur?.notes ?? ""; setSaved((s) => ({ ...s, [q.id]: { answer: a.key, notes } })); persist(q.id, a.key, notes); }} />
                      {a.label[lang]}
                    </label>
                  ))}
                </div>
                {cur && (
                  <div className="mt-3">
                    <label className="label" htmlFor={`n-${q.id}`}>{t("Notes or examples (optional)", "Tala o halimbawa (opsyonal)")}</label>
                    <textarea id={`n-${q.id}`} className="input min-h-16" maxLength={1000} value={cur.notes}
                      onChange={(e) => {
                        const notes = e.target.value;
                        setSaved((s) => ({ ...s, [q.id]: { ...cur, notes } }));
                        clearTimeout(timers.current[q.id]);
                        timers.current[q.id] = setTimeout(() => persist(q.id, cur.answer, notes), 800);
                      }} />
                  </div>
                )}
                <div className="mt-2 flex min-h-6 items-center justify-between gap-2 text-xs" aria-live="polite">
                  <span className={cn(st === "error" ? "text-red-700" : "text-muted")}>{st === "saving" ? t("Saving…", "Sine-save…") : st === "saved" ? t("Saved", "Na-save") : st === "error" ? t("Not saved — try again", "Hindi na-save — subukang muli") : ""}</span>
                  {cur && <button type="button" className="link min-h-9" onClick={async () => {
                    const r = await clearAnswer(sessionId, q.id);
                    if (!r.ok) { toast(r.error, "error"); return; }
                    setSaved((s) => { const n = { ...s }; delete n[q.id]; return n; });
                    setStatus((s) => { const n = { ...s }; delete n[q.id]; return n; });
                  }}>{t("Clear answer", "Burahin ang sagot")}</button>}
                </div>
                {!q.reviewed && <p className="mt-1 text-[11px] text-muted">{t("Question awaiting professional review.", "Tanong na naghihintay ng pagsusuri ng propesyonal.")}</p>}
              </fieldset>
            </li>
          );
        })}
      </ol>
      <div className="card mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">{answered < items.length ? t(`${items.length - answered} question(s) left. You can still see a summary of what you've answered.`, `${items.length - answered} tanong pa. Puwede mo pa ring makita ang buod ng nasagot mo.`) : t("All done. Thank you for taking the time.", "Tapos na. Salamat sa paglalaan ng oras.")}</p>
        <Button loading={finishing} disabled={answered === 0} onClick={async () => {
          setFinishing(true);
          await Promise.all(Object.values(timers.current).map((x) => clearTimeout(x)));
          const r = await completeSession(sessionId);
          setFinishing(false);
          if (!r.ok) { toast(r.error, "error"); return; }
          router.push(`/development/summary/${r.data!.summaryId}`);
        }}>{t("See my observation summary", "Tingnan ang buod")}</Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
export function ParentNotes({ lang, summaryId, initial, editable }: { lang: Lang; summaryId: string; initial: string; editable: boolean }) {
  const fil = lang === "fil";
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  if (!editable) return initial ? <p className="whitespace-pre-line text-sm">{initial}</p> : null;
  return (
    <form onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveParentNotes(summaryId, v); toast(r.ok ? (fil ? "Na-save" : "Notes saved") : r.error, r.ok ? "success" : "error"); }); }}>
      <label className="label" htmlFor="pnotes">{fil ? "Mga tala mo para sa doktor" : "Your notes for the doctor"}</label>
      <textarea id="pnotes" className="input min-h-28" maxLength={3000} value={v} onChange={(e) => setV(e.target.value)}
        placeholder={fil ? "hal. Kailan mo unang napansin, ano ang nakakatulong, mga tanong mo" : "e.g. when you first noticed, what helps, questions you want to ask"} />
      <Button type="submit" variant="tertiary" loading={pending} className="mt-2">{fil ? "I-save ang tala" : "Save notes"}</Button>
    </form>
  );
}

export function SummaryActions({ lang, sessionId, summaryId, editable }: { lang: Lang; sessionId: string; summaryId: string; editable: boolean }) {
  const fil = lang === "fil";
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="no-print flex flex-wrap gap-2">
      <a href={`/development/summary/${summaryId}/print?pdf=1`} className="btn-primary"><Download className="h-4 w-4" aria-hidden />{fil ? "I-download ang PDF" : "Download PDF"}</a>
      <a href={`/development/summary/${summaryId}/print`} className="btn-secondary"><Printer className="h-4 w-4" aria-hidden />{fil ? "Print view" : "Print view"}</a>
      {editable && <Button variant="ghost" loading={pending} onClick={() => start(async () => { const r = await reopenSession(sessionId); if (!r.ok) toast(r.error, "error"); else router.push("/development/questionnaire"); })}>{fil ? "I-update ang mga sagot" : "Update answers"}</Button>}
      {editable && <ConfirmButton className="btn-ghost text-red-700" message={fil ? "Burahin ang buod at mga sagot na ito?" : "Delete this summary and its answers?"}
        onConfirm={async () => { const r = await deleteSession(sessionId); if (!r.ok) toast(r.error, "error"); else router.push("/development/summary"); }}>{fil ? "Burahin" : "Delete"}</ConfirmButton>}
    </div>
  );
}

/** Builds the PDF in the browser from the saved summary (nothing is sent elsewhere). */
export function PdfDownload({ lang, child, date, summary, parentNotes, autoStart }: { lang: Lang; child: string; date: string; summary: Summary; parentNotes: string | null; autoStart?: boolean }) {
  const fil = lang === "fil";
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const t = (en: string, f: string) => (fil ? f : en);

  async function make() {
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 44;
      let y = M;
      const ensure = (h: number) => { if (y + h > H - 50) { doc.addPage(); y = M; } };
      const para = (text: string, size = 10, color: [number, number, number] = [55, 51, 67], style: "normal" | "bold" | "italic" = "normal") => {
        doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color);
        const lines = doc.splitTextToSize(text.replace(/[^\x20-\x7E -ÿ–—’‘“”•]/g, ""), W - 2 * M) as string[];
        for (const ln of lines) { ensure(size + 4); doc.text(ln, M, (y += size + 4)); }
      };
      const heading = (text: string) => { y += 8; ensure(30); para(text, 12, [55, 51, 67], "bold"); y += 2; };
      const bullets = (items: string[]) => { for (const x of items) para(`•  ${x}`, 10); };

      doc.setFillColor(146, 120, 189); doc.rect(0, 0, W, 6, "F");
      para(t("LittleSteps — Developmental observation summary", "LittleSteps — Buod ng obserbasyon sa development"), 16, [55, 51, 67], "bold");
      para(`${child} · ${t("age", "edad")} ${Math.floor(summary.age_months / 12)}y ${summary.age_months % 12}m · ${date}`, 10, [117, 112, 127]);
      y += 6;
      para(t("Prepared by the parent/caregiver using the LittleSteps guide. These are parent observations. It is not a screening result, score or diagnosis.", "Inihanda ng magulang/tagapag-alaga gamit ang LittleSteps guide. Mga obserbasyon ito ng magulang. Hindi ito resulta ng screening, score o diagnosis."), 9, [117, 112, 127], "italic");
      if (summary.regression) { y += 6; para(REGRESSION_ALERT[lang], 10, [160, 60, 20], "bold"); }
      if (summary.observe.length) { y += 4; para(SAFE_STATEMENT[lang], 10, [80, 70, 110], "bold"); }
      heading(t("Things my child is doing", "Mga ginagawa ng anak ko"));
      bullets(summary.developing.length ? summary.developing.map((d) => d.text) : [t("None recorded in this summary.", "Walang naitala.")]);
      heading(t("Things I'd like to discuss", "Mga gusto kong pag-usapan"));
      bullets(summary.observe.length ? summary.observe.map((o) => `${o.text} — ${answerLabel(o.answer, lang)}`) : [t("Nothing noted.", "Walang naitala.")]);
      if (summary.topics.length) { heading(t("Areas", "Mga bahagi")); para(summary.topics.map((d) => DOMAINS[d]?.[lang] ?? d).join(", ")); }
      if (summary.notes.length) { heading(t("My examples", "Mga halimbawa ko")); for (const n of summary.notes) { para(n.text, 10, [55, 51, 67], "bold"); para(n.note); y += 2; } }
      if (parentNotes) { heading(t("Notes for the doctor", "Tala para sa doktor")); para(parentNotes); }
      heading(t("Suggested next steps", "Mga mungkahing susunod na hakbang"));
      bullets(summary.next_steps.map((s) => NEXT_STEPS[s].label[lang]));
      para(`${summary.answered}/${summary.total} ${t("questions answered", "tanong ang nasagot")}`, 8, [117, 112, 127]);
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(150, 145, 160); doc.text(`LittleSteps · ${t("Parent observations — not a diagnosis", "Obserbasyon ng magulang — hindi diagnosis")} · ${i}/${pages}`, M, H - 22); }
      doc.save(`LittleSteps-observations-${child.replace(/[^\w]+/g, "_")}-${date.replace(/[^\w]+/g, "-")}.pdf`);
      toast(t("PDF downloaded", "Na-download ang PDF"));
    } catch {
      toast(t("Could not create the PDF.", "Hindi magawa ang PDF."), "error");
    } finally { setBusy(false); }
  }
  useEffect(() => { if (autoStart && !started.current) { started.current = true; void make(); } });
  return (
    <div className="no-print flex flex-wrap gap-2">
      <Button loading={busy} onClick={make}><Download className="h-4 w-4" aria-hidden />{t("Download PDF", "I-download ang PDF")}</Button>
      <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />{t("Print", "I-print")}</Button>
    </div>
  );
}
