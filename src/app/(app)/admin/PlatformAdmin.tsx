"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addProspectActivity, adminReplySupport, deleteProspect, saveProspect, setFounding, type ProspectInput } from "@/lib/actions/platform";
import { PROSPECT_LABEL, PROSPECT_STATUSES, SUPPORT_LABEL, SUPPORT_STATUS, type SupportCategory } from "@/lib/platform/text";
import { Badge, Button, ConfirmButton, EmptyState, useToast } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Founding Professional toggle
// ---------------------------------------------------------------------------
export function FoundingToggle({ id, founding }: { id: string; founding: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant={founding ? "secondary" : "tertiary"} loading={busy} className="min-h-9" onClick={async () => {
      setBusy(true); const r = await setFounding(id, !founding); setBusy(false);
      if (!r.ok) toast(r.error, "error"); else { toast(founding ? "Founding badge removed" : "Marked as Founding Professional"); router.refresh(); }
    }}>{founding ? "★ Founding — remove" : "Mark as Founding Professional"}</Button>
  );
}

// ---------------------------------------------------------------------------
// Support inbox
// ---------------------------------------------------------------------------
export type SupportRow = { id: string; user_id: string; email: string; category: string; subject: string; body: string; status: string; admin_reply: string | null; replied_at: string | null; created_at: string };

export function SupportAdmin({ rows }: { rows: SupportRow[] }) {
  const open = rows.filter((r) => r.status === "open" || r.status === "in_progress");
  const done = rows.filter((r) => r.status === "resolved" || r.status === "closed");
  return (
    <div className="space-y-4">
      <p className="rounded-2xl bg-sky/50 p-3 text-sm">Replies are sent to the user as an in-app notification and shown on their Help &amp; support page. Email delivery is not connected yet. For account deletion requests, delete the user in Supabase Auth (it cascades all their data), then mark the request resolved.</p>
      {open.length === 0 ? <EmptyState title="No open support requests" /> : open.map((r) => <SupportCard key={r.id} r={r} />)}
      {done.length > 0 && (
        <details className="card"><summary className="cursor-pointer font-semibold">Resolved and closed ({done.length})</summary>
          <div className="mt-3 space-y-3">{done.map((r) => <SupportCard key={r.id} r={r} />)}</div>
        </details>
      )}
    </div>
  );
}

function SupportCard({ r }: { r: SupportRow }) {
  const toast = useToast();
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState(r.status === "open" ? "resolved" : r.status);
  const [busy, setBusy] = useState(false);
  const st = SUPPORT_STATUS[r.status] ?? SUPPORT_STATUS.open;
  const urgent = r.category === "safety" || r.category === "account_deletion" || r.category === "privacy" || r.category === "data_export";
  return (
    <article className="card space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge tone={st.tone}>{st.en}</Badge>
        <Badge tone={urgent ? "red" : "lavender"}>{SUPPORT_LABEL[r.category as SupportCategory]?.en ?? r.category}</Badge>
        <span className="text-muted">{r.email} · {formatDateTime(r.created_at)}</span>
      </div>
      <h3 className="font-semibold">{r.subject}</h3>
      <p className="whitespace-pre-wrap text-sm">{r.body}</p>
      {r.admin_reply && <div className="rounded-xl bg-lavender-soft p-3 text-sm"><div className="text-xs font-semibold">Last reply{r.replied_at ? ` · ${formatDateTime(r.replied_at)}` : ""}</div><p className="whitespace-pre-wrap">{r.admin_reply}</p></div>}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <textarea className="input min-h-20" placeholder="Write a reply (optional)" value={reply} maxLength={4000} onChange={(e) => setReply(e.target.value)} />
        <div className="flex flex-col gap-2">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            {Object.entries(SUPPORT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.en}</option>)}
          </select>
          <Button loading={busy} onClick={async () => {
            setBusy(true); const res = await adminReplySupport(r.id, status, reply); setBusy(false);
            if (!res.ok) toast(res.error, "error"); else { toast(reply.trim() ? "Reply sent" : "Status updated"); setReply(""); router.refresh(); }
          }}>{reply.trim() ? "Send reply" : "Update status"}</Button>
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Recruitment CRM
// ---------------------------------------------------------------------------
export type ProspectRow = {
  id: string; full_name: string; profession: string | null; clinic_name: string | null; city: string | null; email: string | null; phone: string | null;
  source: string | null; status: (typeof PROSPECT_STATUSES)[number]; founding_candidate: boolean; next_follow_up: string | null; notes: string | null;
  specialist_id: string | null; created_at: string; updated_at: string;
};
export type ProspectActivity = { id: string; prospect_id: string; kind: string; body: string | null; from_status: string | null; to_status: string | null; created_at: string };

const STATUS_TONE: Record<string, "gray" | "sky" | "lavender" | "amber" | "sage" | "red"> = {
  prospect: "gray", contacted: "sky", interested: "lavender", application_started: "amber", application_submitted: "amber", verified: "sage", not_interested: "red",
};

export function RecruitmentCRM({ rows, activity }: { rows: ProspectRow[]; activity: ProspectActivity[] }) {
  const [filter, setFilter] = useState<string>("all");
  const [adding, setAdding] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const shown = rows.filter((r) => filter === "all" ? true : filter === "due" ? !!r.next_follow_up && r.next_follow_up <= today && r.status !== "verified" && r.status !== "not_interested" : filter === "founding" ? r.founding_candidate : r.status === filter);
  const counts = Object.fromEntries(PROSPECT_STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length]));
  const due = rows.filter((r) => r.next_follow_up && r.next_follow_up <= today && r.status !== "verified" && r.status !== "not_interested").length;
  return (
    <div className="space-y-4">
      <p className="rounded-2xl bg-sky/50 p-3 text-sm">Track outreach to professionals. Only admins can see this list. Store only work contact details that professionals have made public or shared with you, and remove anyone who asks. Joining LittleSteps is free for professionals.</p>
      <div className="flex flex-wrap gap-2">
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>All ({rows.length})</FilterChip>
        <FilterChip active={filter === "due"} onClick={() => setFilter("due")}>Follow-up due ({due})</FilterChip>
        <FilterChip active={filter === "founding"} onClick={() => setFilter("founding")}>Founding candidates ({rows.filter((r) => r.founding_candidate).length})</FilterChip>
        {PROSPECT_STATUSES.map((s) => <FilterChip key={s} active={filter === s} onClick={() => setFilter(s)}>{PROSPECT_LABEL[s]} ({counts[s]})</FilterChip>)}
      </div>
      {adding ? <ProspectForm onDone={() => setAdding(false)} /> : <Button onClick={() => setAdding(true)}>Add prospect</Button>}
      {shown.length === 0 ? <EmptyState title="No prospects here" /> : shown.map((r) => <ProspectCard key={r.id} r={r} activity={activity.filter((a) => a.prospect_id === r.id)} today={today} />)}
    </div>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={active} className={active ? "min-h-9 rounded-full bg-lavender-strong px-3 text-sm text-white" : "min-h-9 rounded-full bg-white px-3 text-sm shadow-[var(--shadow-soft)] hover:bg-lavender-soft"}>{children}</button>;
}

function ProspectCard({ r, activity, today }: { r: ProspectRow; activity: ProspectActivity[]; today: string }) {
  const toast = useToast();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<"note" | "email" | "call" | "message" | "meeting">("note");
  const [busy, setBusy] = useState(false);
  if (editing) return <ProspectForm initial={r} onDone={() => setEditing(false)} />;
  const overdue = r.next_follow_up && r.next_follow_up <= today && r.status !== "verified" && r.status !== "not_interested";
  return (
    <article className="card space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{r.full_name}{r.founding_candidate && <span className="ml-2 text-xs text-amber-800">★ Founding candidate</span>}</h3>
          <p className="text-sm text-muted">{[r.profession, r.clinic_name, r.city].filter(Boolean).join(" · ") || "—"}</p>
          <p className="text-xs text-muted">{[r.email, r.phone, r.source && `Source: ${r.source}`].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge tone={STATUS_TONE[r.status]}>{PROSPECT_LABEL[r.status]}</Badge>
          {r.next_follow_up && <span className={overdue ? "text-xs font-semibold text-red-700" : "text-xs text-muted"}>Follow up {formatDate(r.next_follow_up)}</span>}
        </div>
      </div>
      {r.notes && <p className="whitespace-pre-wrap text-sm">{r.notes}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="tertiary" className="min-h-9" onClick={() => setEditing(true)}>Edit</Button>
        {r.specialist_id && <a className="btn-ghost min-h-9" href={`/specialists/${r.specialist_id}`}>Listing →</a>}
        <ConfirmButton className="btn-ghost min-h-9 text-red-700" message="Delete this prospect and its activity?" onConfirm={async () => {
          const res = await deleteProspect(r.id); if (!res.ok) toast(res.error, "error"); else router.refresh();
        }}>Delete</ConfirmButton>
      </div>
      <details>
        <summary className="cursor-pointer text-sm font-medium">Activity ({activity.length})</summary>
        <form className="mt-2 flex flex-wrap gap-2" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true);
          const res = await addProspectActivity(r.id, { kind, body: note }); setBusy(false);
          if (!res.ok) toast(res.error, "error"); else { setNote(""); router.refresh(); }
        }}>
          <select className="input w-auto" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Activity type">
            {(["note", "email", "call", "message", "meeting"] as const).map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
          </select>
          <input className="input min-w-0 flex-1" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder="What happened?" />
          <Button type="submit" variant="tertiary" loading={busy} disabled={!note.trim()}>Log</Button>
        </form>
        <ul className="mt-2 space-y-1 text-sm">{activity.map((a) => (
          <li key={a.id} className="text-muted"><span className="text-ink">{formatDateTime(a.created_at)}</span> · {a.kind === "status" ? `Status: ${PROSPECT_LABEL[a.from_status as keyof typeof PROSPECT_LABEL] ?? a.from_status} → ${PROSPECT_LABEL[a.to_status as keyof typeof PROSPECT_LABEL] ?? a.to_status}` : `${a.kind}: ${a.body}`}</li>
        ))}</ul>
      </details>
    </article>
  );
}

function ProspectForm({ initial, onDone }: { initial?: ProspectRow; onDone: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const [v, setV] = useState<ProspectInput>({
    full_name: initial?.full_name ?? "", profession: initial?.profession ?? "", clinic_name: initial?.clinic_name ?? "", city: initial?.city ?? "",
    email: initial?.email ?? "", phone: initial?.phone ?? "", source: initial?.source ?? "", status: initial?.status ?? "prospect",
    founding_candidate: initial?.founding_candidate ?? false, next_follow_up: initial?.next_follow_up ?? "", notes: initial?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof ProspectInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((o) => ({ ...o, [k]: e.target.value }));
  return (
    <form className="card grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await saveProspect(v, initial?.id); setBusy(false);
      if (!r.ok) toast(r.error, "error"); else { toast("Saved"); onDone(); router.refresh(); }
    }}>
      <label><span className="label">Name</span><input className="input" required value={v.full_name} onChange={set("full_name")} /></label>
      <label><span className="label">Profession</span><input className="input" value={v.profession ?? ""} onChange={set("profession")} placeholder="e.g. Occupational therapist" /></label>
      <label><span className="label">Clinic</span><input className="input" value={v.clinic_name ?? ""} onChange={set("clinic_name")} /></label>
      <label><span className="label">City</span><input className="input" value={v.city ?? ""} onChange={set("city")} /></label>
      <label><span className="label">Work email</span><input className="input" type="email" value={v.email ?? ""} onChange={set("email")} /></label>
      <label><span className="label">Work phone</span><input className="input" value={v.phone ?? ""} onChange={set("phone")} /></label>
      <label><span className="label">Source</span><input className="input" value={v.source ?? ""} onChange={set("source")} placeholder="Referral, event, clinic website…" /></label>
      <label><span className="label">Status</span><select className="input" value={v.status} onChange={set("status")}>{PROSPECT_STATUSES.map((s) => <option key={s} value={s}>{PROSPECT_LABEL[s]}</option>)}</select></label>
      <label><span className="label">Next follow-up</span><input className="input" type="date" value={v.next_follow_up ?? ""} onChange={set("next_follow_up")} /></label>
      <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" checked={v.founding_candidate} onChange={(e) => setV((o) => ({ ...o, founding_candidate: e.target.checked }))} /> Founding Professional candidate</label>
      <label className="sm:col-span-2"><span className="label">Notes</span><textarea className="input min-h-20" value={v.notes ?? ""} maxLength={4000} onChange={set("notes")} /></label>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" loading={busy}>Save</Button><Button variant="ghost" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}
