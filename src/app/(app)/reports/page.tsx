import { FileText } from "lucide-react";
import Link from "next/link";
import { getPlan, getSession, requireChild } from "@/lib/session";
import { buildReport, isBasicReport, REPORT_TYPES, type ReportType } from "@/lib/reports";
import { daysAgoISO, formatDate, formatDateTime, humanize, todayISO } from "@/lib/utils";
import { PageHeader } from "@/components/ui/server";
import { Alert, Badge, EmptyState } from "@/components/ui";
import { SimpleBar } from "@/components/charts";
import { ExportButton } from "./ExportButton";
import { DeleteReport } from "./DeleteReport";

export const metadata = { title: "Reports" };

const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ type?: string; start?: string; end?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const { plus } = await getPlan();
  const requested = (REPORT_TYPES.some((t) => t.value === sp.type) ? sp.type : null) as ReportType | null;
  const locked = !!requested && !plus && !isBasicReport(requested);
  const type = locked ? null : requested;
  const start = isDate(sp.start) ? sp.start! : daysAgoISO(30);
  const end = isDate(sp.end) ? sp.end! : todayISO();
  const rangeError = start > end ? "The start date must be before the end date." : null;
  const report = type && !rangeError ? await buildReport(supabase, child, type, start, end) : null;
  const { data: history } = await supabase.from("reports").select("id,report_type,start_date,end_date,created_at").eq("child_id", child.id).order("created_at", { ascending: false }).limit(20);

  return (
    <div>
      <div className="no-print"><PageHeader title="Reports" emoji="📄" subtitle={`Summaries of ${child.name}'s records to share with your pediatrician, therapists or school.`} /></div>
      <form action="/reports" className="card no-print mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
        <label><span className="label">Report type</span>
          <select name="type" className="input" defaultValue={type ?? "summary"}>{REPORT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}{!plus && !isBasicReport(t.value) ? " (Plus)" : ""}</option>)}</select>
        </label>
        <label><span className="label">From</span><input type="date" name="start" className="input" defaultValue={start} max={todayISO()} /></label>
        <label><span className="label">To</span><input type="date" name="end" className="input" defaultValue={end} max={todayISO()} /></label>
        <button className="btn-primary"><FileText className="h-4 w-4" />Generate</button>
      </form>
      {rangeError && <Alert tone="danger">{rangeError}</Alert>}
      {locked && (
        <div className="card no-print mb-4 flex flex-wrap items-center justify-between gap-3 bg-lavender-soft">
          <div>
            <p className="font-semibold">Unlock more support with LittleSteps Plus.</p>
            <p className="text-sm text-muted">Free includes the pediatrician visit summary and milestone reports. Focused reports and insights are part of Plus. Your records are never locked.</p>
          </div>
          <Link href="/billing" className="btn-primary">Upgrade to Plus</Link>
        </div>
      )}

      {report ? (
        <article className="space-y-4">
          <div className="card flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="h1">{report.title}</h2>
              <p className="text-sm text-muted">{report.child} · {report.age} · {formatDate(report.start)} – {formatDate(report.end)}</p>
              {report.isDemo && <Badge tone="amber" className="mt-1">Demo data</Badge>}
            </div>
            <ExportButton report={report} childId={child.id} />
          </div>
          <Alert>This report summarises observations recorded in LittleSteps — mostly by parents and caregivers, with clinician entries labelled. It is not a diagnosis or clinical assessment.</Alert>
          {report.sections.map((sec, i) => (
            <section key={i} className="card break-inside-avoid">
              <h3 className="h2 mb-1">{sec.heading}</h3>
              {sec.note && <p className="mb-2 text-xs text-muted">{sec.note}</p>}
              {sec.kv && <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">{sec.kv.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="whitespace-pre-wrap">{v}</dd></div>)}</dl>}
              {sec.chart && <div className="mt-3"><SimpleBar data={sec.chart.data} xKey={sec.chart.xKey} bars={sec.chart.bars} stacked={sec.chart.bars.length > 1} /></div>}
              {sec.table && (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead><tr className="border-b border-line text-xs text-muted">{sec.table.head.map((h) => <th key={h} className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead>
                    <tbody>{sec.table.rows.map((r, j) => <tr key={j} className="border-b border-line/60 align-top">{r.map((c, k) => <td key={k} className="py-2 pr-3">{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
              {!sec.kv && !sec.table && !sec.chart && sec.empty && <p className="text-sm text-muted">{sec.empty}</p>}
            </section>
          ))}
        </article>
      ) : (
        <EmptyState icon={<FileText className="h-8 w-8" />} title="Choose a report type and date range" hint="Reports are built only from records saved in LittleSteps. Download as PDF or print." />
      )}

      <section className="no-print mt-8">
        <h2 className="h2 mb-2">Exported reports</h2>
        {!history?.length ? <p className="text-sm text-muted">No reports exported yet.</p> : (
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.id} className="card flex items-center justify-between gap-2 p-3 text-sm">
                <a className="min-w-0 flex-1" href={`/reports?type=${h.report_type}&start=${h.start_date}&end=${h.end_date}`}>
                  <div className="font-medium">{REPORT_TYPES.find((t) => t.value === h.report_type)?.label ?? humanize(h.report_type)}</div>
                  <div className="text-xs text-muted">{formatDate(h.start_date)} – {formatDate(h.end_date)} · exported {formatDateTime(h.created_at)}</div>
                </a>
                <DeleteReport id={h.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
