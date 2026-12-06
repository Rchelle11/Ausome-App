"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Spinner, useToast } from "@/components/ui";
import { credentialDocUrl, moderate, reviewJoin, reviewProfessional, revokeProfessional, suspendMember } from "@/lib/actions/community";

export type QueueItem = {
  key: string; target: "post" | "comment"; id: string; postId: string; title: string | null; body: string; status: string;
  authorId: string; authorName: string; urgent: boolean; reasons: string[]; details: string[]; reportIds: string[]; reportCount: number; createdAt: string;
};

function useRun() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) => {
    setBusy(key);
    const r = await fn();
    setBusy(null);
    if (!r.ok) toast(r.error ?? "Failed", "error"); else { toast(msg); router.refresh(); }
  };
  return { busy, run };
}

export function ModerationQueue({ items }: { items: QueueItem[] }) {
  const { busy, run } = useRun();
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!items.length) return <p className="card text-sm text-muted">Nothing waiting for review. 🎉</p>;
  return (
    <ul className="space-y-3">
      {items.map((it) => {
        const note = notes[it.key] ?? "";
        return (
          <li key={it.key} className={`card space-y-2 p-4 ${it.urgent ? "ring-2 ring-red-300" : ""}`}>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {it.urgent && <Badge tone="red">Urgent</Badge>}
              <Badge tone="gray">{it.target}</Badge>
              <Badge tone={it.status === "published" ? "sage" : it.status === "removed" ? "red" : "amber"}>{it.status.replace("_", " ")}</Badge>
              {it.reasons.map((r) => <Badge key={r} tone="lavender">{r.replace(/_/g, " ")}</Badge>)}
              <span className="text-muted">{it.reportCount} report{it.reportCount === 1 ? "" : "s"} · {new Date(it.createdAt).toLocaleString("en-PH")}</span>
            </div>
            <p className="text-sm"><b>{it.authorName}</b></p>
            {it.title && <p className="font-semibold">{it.title}</p>}
            <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl bg-cream p-3 text-sm">{it.body}</p>
            {it.details.length > 0 && <ul className="list-disc pl-5 text-xs text-muted">{it.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
            <a className="text-xs text-lavender-dark underline" href={`/community/post/${it.postId}`} target="_blank" rel="noreferrer">Open in Parent Circle</a>
            <input className="input" placeholder="Reason (shown in the moderation log)" value={note} onChange={(e) => setNotes({ ...notes, [it.key]: e.target.value })} maxLength={500} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-danger min-h-9" disabled={!!busy} onClick={() => run(it.key + "r", () => moderate(it.target, it.id, "remove", note || "Breaks community guidelines"), "Removed")}>{busy === it.key + "r" && <Spinner />}Remove</button>
              <button type="button" className="btn-soft min-h-9" disabled={!!busy} onClick={() => run(it.key + "k", () => moderate(it.target, it.id, "restore", note || "Reviewed — no breach"), "Kept / restored")}>{busy === it.key + "k" && <Spinner />}Keep / restore</button>
              <button type="button" className="btn-ghost min-h-9" disabled={!!busy} onClick={() => {
                if (!note.trim()) { window.alert("Please write a reason first."); return; }
                const days = Number(window.prompt("Pause this member's posting for how many days?", "7"));
                if (!Number.isInteger(days) || days < 1) return;
                run(it.key + "s", () => suspendMember(it.authorId, days, note), "Member paused");
              }}>{busy === it.key + "s" && <Spinner />}Pause author…</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export type VerificationItem = {
  id: string; userId: string; displayName: string; profession: string; full_name: string; license_type: string; license_number: string;
  issuing_body: string; document_path: string | null; bio: string | null; created_at: string;
};

export function VerificationQueue({ items, selfId }: { items: VerificationItem[]; selfId: string }) {
  const { busy, run } = useRun();
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!items.length) return <p className="card text-sm text-muted">No verification requests.</p>;
  return (
    <ul className="space-y-3">
      {items.map((v) => (
        <li key={v.id} className="card space-y-2 p-4 text-sm">
          <p className="font-semibold">{v.full_name} <span className="font-normal text-muted">(“{v.displayName}” in Parent Circle)</span></p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted">Profession</dt><dd>{v.profession.replace(/_/g, " ")}</dd>
            <dt className="text-muted">Licence</dt><dd>{v.license_type}</dd>
            <dt className="text-muted">Number</dt><dd className="font-mono">{v.license_number}</dd>
            <dt className="text-muted">Issued by</dt><dd>{v.issuing_body}</dd>
            <dt className="text-muted">Submitted</dt><dd>{new Date(v.created_at).toLocaleString("en-PH")}</dd>
          </dl>
          {v.bio && <p className="rounded-xl bg-cream p-2 text-xs">{v.bio}</p>}
          {v.document_path && <button type="button" className="text-xs text-lavender-dark underline" onClick={async () => { const u = await credentialDocUrl(v.document_path!); if (u) window.open(u, "_blank", "noopener"); }}>Open uploaded document (private, 5-minute link)</button>}
          <p className="text-xs text-amber-800">Check the licence with the issuing body (e.g. PRC online verification) before approving. Never approve based on the upload alone.</p>
          <input className="input" placeholder="How you verified it (required), or why it's declined" value={notes[v.id] ?? ""} onChange={(e) => setNotes({ ...notes, [v.id]: e.target.value })} maxLength={1000} />
          <div className="flex gap-2">
            <button type="button" className="btn-primary min-h-9" disabled={!!busy || v.userId === selfId} onClick={() => run(v.id + "a", () => reviewProfessional(v.id, true, notes[v.id] ?? ""), "Verified")}>{busy === v.id + "a" && <Spinner />}Approve</button>
            <button type="button" className="btn-danger min-h-9" disabled={!!busy || v.userId === selfId} onClick={() => run(v.id + "d", () => reviewProfessional(v.id, false, notes[v.id] ?? ""), "Declined")}>{busy === v.id + "d" && <Spinner />}Decline</button>
          </div>
          {v.userId === selfId && <p className="text-xs text-muted">Another administrator must review your own request.</p>}
        </li>
      ))}
    </ul>
  );
}

export function RevokeButton({ userId }: { userId: string }) {
  const { busy, run } = useRun();
  return <button type="button" className="btn-ghost min-h-8 text-xs" disabled={!!busy} onClick={() => {
    const reason = window.prompt("Why is the verification being revoked?");
    if (reason && reason.trim().length > 2) run("rv", () => revokeProfessional(userId, reason), "Revoked");
  }}>{busy && <Spinner />}Revoke</button>;
}

export function UnsuspendButton({ userId }: { userId: string }) {
  const { busy, run } = useRun();
  return <button type="button" className="btn-ghost min-h-8 text-xs" disabled={!!busy} onClick={() => run("us", () => suspendMember(userId, 0, "Pause lifted"), "Pause lifted")}>{busy && <Spinner />}Lift pause</button>;
}

export function JoinRequestButtons({ id }: { id: string }) {
  const { busy, run } = useRun();
  return (
    <span className="flex gap-1">
      <button type="button" className="btn-soft min-h-8 text-xs" disabled={!!busy} onClick={() => run("a", () => reviewJoin(id, true), "Approved")}>Approve</button>
      <button type="button" className="btn-ghost min-h-8 text-xs" disabled={!!busy} onClick={() => run("d", () => reviewJoin(id, false), "Declined")}>Decline</button>
    </span>
  );
}

export function DismissReportButton({ id }: { id: string }) {
  const { busy, run } = useRun();
  return <button type="button" className="btn-ghost min-h-8 text-xs" disabled={!!busy} onClick={() => run("dr", () => moderate("report", id, "dismiss", "No action needed"), "Dismissed")}>Dismiss</button>;
}
