"use client";

import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { useToast } from "@/components/ui";
import { recordReportExport } from "@/lib/actions/reports";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { ReportData } from "@/lib/reports";

const DISCLAIMER = "This report summarises observations recorded in LittleSteps, mostly by parents/caregivers. It is not a diagnosis or clinical assessment. Please review it together with your child's healthcare and therapy team.";

export function ExportButton({ report, childId }: { report: ReportData; childId: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function exportPdf() {
    setBusy(true);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const W = doc.internal.pageSize.getWidth();
      const M = 40;
      let y = M;
      doc.setFillColor(155, 131, 201); doc.rect(0, 0, W, 6, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(56, 52, 68);
      doc.text(`LittleSteps — ${report.title}`, M, (y += 14));
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(110, 105, 120);
      doc.text(`${report.child} · ${report.age} · ${formatDate(report.start)} – ${formatDate(report.end)} · Generated ${formatDateTime(report.generatedAt)}`, M, (y += 18));
      if (report.isDemo) { doc.setTextColor(200, 60, 60); doc.text("DEMO DATA — this report was generated from sample data.", M, (y += 14)); }
      doc.setTextColor(110, 105, 120);
      const d = doc.splitTextToSize(DISCLAIMER, W - 2 * M);
      doc.text(d, M, (y += 16)); y += d.length * 12;

      for (const sec of report.sections) {
        if (y > doc.internal.pageSize.getHeight() - 100) { doc.addPage(); y = M; }
        doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(56, 52, 68);
        doc.text(sec.heading, M, (y += 18));
        y += 4;
        if (sec.note) {
          doc.setFont("helvetica", "italic"); doc.setFontSize(9); doc.setTextColor(110, 105, 120);
          const n = doc.splitTextToSize(sec.note, W - 2 * M); doc.text(n, M, (y += 10)); y += n.length * 10;
        }
        const body = sec.table?.rows ?? sec.kv?.map(([k, v]) => [k, v]) ?? (sec.chart ? sec.chart.data.map((r) => [String(r[sec.chart!.xKey]), ...sec.chart!.bars.map((b) => String(r[b.key] ?? 0))]) : null);
        const head = sec.table?.head ?? (sec.chart ? [sec.chart.xKey === "date" ? "Date" : "", ...sec.chart.bars.map((b) => b.label)] : undefined);
        if (body && body.length) {
          autoTable(doc, {
            startY: y + 2, margin: { left: M, right: M }, head: head ? [head] : undefined, body,
            styles: { fontSize: 8.5, cellPadding: 4, textColor: [56, 52, 68], overflow: "linebreak" },
            headStyles: { fillColor: [238, 232, 247], textColor: [80, 70, 110], fontStyle: "bold" },
            columnStyles: sec.kv ? { 0: { fontStyle: "bold", cellWidth: 170 } } : {},
            theme: "grid",
          });
          y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
        } else if (sec.empty) {
          doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(140, 135, 150);
          doc.text(sec.empty, M, (y += 12)); y += 4;
        }
      }
      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i); doc.setFontSize(8); doc.setTextColor(150, 145, 160);
        doc.text(`LittleSteps · Not a diagnosis · Page ${i} of ${pages}`, M, doc.internal.pageSize.getHeight() - 20);
      }
      doc.save(`LittleSteps-${report.type}-${report.child.replace(/[^\w]+/g, "_")}-${report.start}_to_${report.end}.pdf`);
      const r = await recordReportExport({ childId, type: report.type, start: report.start, end: report.end, sections: report.sections.map((s) => s.heading) });
      if (!r.ok) toast(r.error, "error"); else toast("PDF downloaded");
    } catch {
      toast("Could not create the PDF.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print flex flex-wrap gap-2">
      <button className="btn-primary" onClick={exportPdf} disabled={busy}><Download className="h-4 w-4" />{busy ? "Preparing…" : "Download PDF"}</button>
      <button className="btn-soft" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</button>
    </div>
  );
}
