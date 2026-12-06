"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminResolveMessageReport, adminReviewMessageReport, type ReviewedMessage } from "@/lib/actions/messages";
import { REPORT_REASONS } from "@/lib/messages/text";
import { Badge, Button, EmptyState, useToast } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";

type Row = { id: string; reason: string; details: string | null; status: string; created_at: string; admin_note: string | null; reviewed_at: string | null };

export function MessageReports({ rows }: { rows: Row[] }) {
  const open = rows.filter((r) => r.status === "open");
  const done = rows.filter((r) => r.status !== "open");
  return (
    <div className="space-y-4">
      <p className="rounded-2xl bg-sky/50 p-3 text-sm">Conversations are private. To read a reported message you must write a reason; the view is saved in the audit log and shows only the reported message and up to 5 messages before it.</p>
      {open.length === 0 ? <EmptyState title="No open message reports" /> : open.map((r) => <ReportCard key={r.id} r={r} />)}
      {done.length > 0 && (
        <details className="card"><summary className="cursor-pointer font-semibold">Resolved ({done.length})</summary>
          <ul className="mt-2 divide-y divide-line text-sm">{done.map((r) => (
            <li key={r.id} className="py-2"><Badge tone={r.status === "actioned" ? "red" : "gray"}>{r.status}</Badge> {REPORT_REASONS.find((x) => x.key === r.reason)?.en ?? r.reason} · {formatDateTime(r.created_at)}{r.admin_note ? ` · ${r.admin_note}` : ""}</li>
          ))}</ul>
        </details>
      )}
    </div>
  );
}

function ReportCard({ r }: { r: Row }) {
  const toast = useToast();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [view, setView] = useState<ReviewedMessage | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const resolve = async (status: "reviewed" | "actioned" | "dismissed") => {
    setBusy(status); const res = await adminResolveMessageReport(r.id, status, note); setBusy(null);
    if (!res.ok) toast(res.error, "error"); else { toast("Report updated"); router.refresh(); }
  };
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="amber">{REPORT_REASONS.find((x) => x.key === r.reason)?.en ?? r.reason}</Badge>
        <span className="text-xs text-muted">{formatDateTime(r.created_at)}</span>
      </div>
      {r.details && <p className="text-sm">Reporter note: {r.details}</p>}
      {!view ? (
        <div className="flex flex-wrap gap-2">
          <input className="input min-w-0 flex-1" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Reason for viewing (required, saved in the audit log)" aria-label="Reason for viewing" />
          <Button variant="secondary" disabled={reason.trim().length < 10} loading={busy === "view"} onClick={async () => {
            setBusy("view"); const res = await adminReviewMessageReport(r.id, reason); setBusy(null);
            if (!res.ok || !res.data) toast(res.ok ? "Not found" : res.error, "error"); else setView(res.data);
          }}>View reported message</Button>
        </div>
      ) : (
        <div className="space-y-1 rounded-xl bg-lavender-soft/50 p-3 text-sm">
          {view.context.map((c, i) => <p key={i} className="text-muted"><span className="font-medium">{c.sender_role ?? "?"}:</span> {c.body}</p>)}
          <p className="rounded-lg bg-white p-2"><span className="font-semibold">{view.message.sender_role ?? "?"} (reported):</span> {view.message.body}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input className="input min-w-0 flex-1" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Moderator note (optional)" aria-label="Moderator note" />
        <Button variant="danger" loading={busy === "actioned"} onClick={() => resolve("actioned")}>Remove message</Button>
        <Button variant="secondary" loading={busy === "reviewed"} onClick={() => resolve("reviewed")}>Mark reviewed</Button>
        <Button variant="ghost" loading={busy === "dismissed"} onClick={() => resolve("dismissed")}>Dismiss</Button>
      </div>
    </div>
  );
}
