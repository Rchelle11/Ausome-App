"use client";

import { useState } from "react";
import { Modal, Spinner, useToast } from "@/components/ui";
import { reportContent } from "@/lib/actions/community";
import { REPORT_REASONS, type ReportReason } from "@/lib/community/text";
import type { Lang } from "@/lib/i18n";

export function ReportDialog({ open, onClose, lang, target }: {
  open: boolean; onClose: () => void; lang: Lang; target: { postId?: string; commentId?: string; userId?: string };
}) {
  const fil = lang === "fil";
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const urgent = reason === "child_safety" || reason === "self_harm";

  const submit = async () => {
    if (!reason) return;
    setBusy(true);
    const r = await reportContent({ ...target, reason, details: details || undefined });
    setBusy(false);
    if (!r.ok) { toast(r.error, "error"); return; }
    toast(fil ? "Salamat. Susuriin ito ng moderator." : "Thank you. A moderator will review it.");
    setReason(""); setDetails(""); onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={fil ? "I-report" : "Report"}>
      <p className="mb-3 text-sm text-muted">{fil
        ? "Hindi malalaman ng iba na ikaw ang nag-report. Ano ang problema?"
        : "Reports are private — the person won't see who reported. What's wrong?"}</p>
      <fieldset className="space-y-1.5">
        <legend className="sr-only">{fil ? "Dahilan" : "Reason"}</legend>
        {(Object.keys(REPORT_REASONS) as ReportReason[]).map((k) => (
          <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${reason === k ? "bg-lavender-soft font-semibold" : "hover:bg-cream"}`}>
            <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} className="accent-[var(--color-lavender)]" />
            {REPORT_REASONS[k][lang]}
          </label>
        ))}
      </fieldset>
      {urgent && (
        <div className="mt-3 rounded-2xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          <p className="font-semibold">{fil ? "Kung may panganib ngayon mismo:" : "If someone is in danger right now:"}</p>
          <p>{fil
            ? "Tumawag sa 911. Para sa batang nasa panganib: Bantay Bata 163. Para sa krisis sa kalusugang pangkaisipan: NCMH 1553. Hindi nababantayan ng moderator ang mga report nang 24 oras."
            : "Call 911. For a child at risk: Bantay Bata 163. Mental health crisis: NCMH 1553. Reports are not monitored 24 hours a day."}</p>
        </div>
      )}
      <label className="mt-3 block">
        <span className="label">{fil ? "Dagdag na detalye (opsyonal)" : "Anything else we should know? (optional)"}</span>
        <textarea className="input min-h-20" maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onClose}>{fil ? "Kanselahin" : "Cancel"}</button>
        <button type="button" className="btn-primary" disabled={!reason || busy} onClick={submit}>{busy && <Spinner />}{fil ? "Ipadala ang report" : "Send report"}</button>
      </div>
    </Modal>
  );
}
