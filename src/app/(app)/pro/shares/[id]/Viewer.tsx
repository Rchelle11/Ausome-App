"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, ConfirmButton, LoadingState, useToast } from "@/components/ui";
import type { Lang } from "@/lib/i18n";
import { humanize } from "@/lib/utils";
import { deleteProNote, readSharedRecords, saveProNote } from "@/lib/actions/specialists";
import { NOTE_TYPES, RECORD_TYPES } from "@/lib/specialists/text";
import { OpenReferral } from "../../ProClient";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

const isIso = (v: string) => /^\d{4}-\d{2}-\d{2}(T|$)/.test(v);
function show(v: Json): string {
  if (v === null || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string" && isIso(v)) return new Date(v).toLocaleString("en-PH", v.length > 10 ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
  if (Array.isArray(v)) return v.map((x) => show(x)).join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function Rows({ items }: { items: { [k: string]: Json }[] }) {
  if (!items.length) return <p className="text-sm text-muted">No records in this period.</p>;
  return (
    <ul className="space-y-2">
      {items.map((it, i) => (
        <li key={i} className="rounded-xl border border-line p-3 text-sm">
          <dl className="grid gap-x-3 gap-y-1 sm:grid-cols-[10rem_1fr]">
            {Object.entries(it).filter(([, v]) => v !== null && v !== "" && !(Array.isArray(v) && !v.length)).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{humanize(k)}</dt><dd className="whitespace-pre-line">{typeof v === "object" && v && !Array.isArray(v) ? <Value v={v} /> : show(v)}</dd></div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

function Value({ v }: { v: Json }) {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return <dl className="grid gap-x-3 sm:grid-cols-[8rem_1fr]">{Object.entries(v).map(([k, x]) => <div key={k} className="contents"><dt className="text-muted">{humanize(k)}</dt><dd>{Array.isArray(x) ? x.map((y) => (typeof y === "object" ? JSON.stringify(y) : String(y))).join("; ") : show(x)}</dd></div>)}</dl>;
  }
  return <>{show(v)}</>;
}

export function RecordViewer({ lang, shareId, types }: { lang: Lang; shareId: string; types: string[] }) {
  const fil = lang === "fil";
  const toast = useToast();
  const [type, setType] = useState<string | null>(null);
  const [data, setData] = useState<{ [k: string]: Json } | null>(null);
  const [pending, start] = useTransition();
  const open = (k: string) => start(async () => {
    setType(k); setData(null);
    const r = await readSharedRecords(shareId, k);
    if (!r.ok) { toast(r.error, "error"); return; }
    setData(r.data as { [k: string]: Json });
  });
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={fil ? "Mga uri ng record" : "Record types"}>
        {RECORD_TYPES.filter((r) => types.includes(r.key)).map((r) => (
          <button key={r.key} type="button" aria-pressed={type === r.key} className="chip min-h-11 px-4 text-sm" onClick={() => open(r.key)}>{r.emoji} {r.label[lang]}</button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{fil ? "Naitatala ang bawat pagbukas at nakikita ito ng magulang." : "Each time you open a record type it is logged, and the parent can see it."}</p>
      <div className="mt-4" aria-live="polite">
        {pending && <LoadingState rows={2} />}
        {!pending && data && type && (
          <div className="space-y-4">
            {Object.entries(data).map(([section, v]) => (
              <section key={section}>
                <h3 className="mb-2 font-semibold">{humanize(section)}</h3>
                {type === "referrals" && section === "documents" && Array.isArray(v)
                  ? <ul className="space-y-1">{(v as { id: string; file_name: string }[]).map((d) => <li key={d.id}><OpenReferral lang={lang} documentId={d.id} shareId={shareId} name={d.file_name} /></li>)}</ul>
                  : Array.isArray(v) ? <Rows items={v as { [k: string]: Json }[]} />
                  : <div className="rounded-xl border border-line p-3 text-sm"><Value v={v} /></div>}
              </section>
            ))}
          </div>
        )}
        {!pending && !data && <p className="text-sm text-muted">{fil ? "Pumili ng uri ng record." : "Choose a record type to view."}</p>}
      </div>
    </div>
  );
}

export type Note = { id: string; note_type: string; title: string; body: string; session_date: string; goal_status: string | null; shared_with_parent: boolean };

export function NoteEditor({ lang, shareId, existing, onDone }: { lang: Lang; shareId: string; existing?: Note; onDone?: () => void }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState(existing?.note_type ?? "consultation");
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget); const form = e.currentTarget;
      setBusy(true);
      const r = await saveProNote({
        share_id: shareId, note_type: type as never, title: String(f.get("title")), body: String(f.get("body")), session_date: String(f.get("session_date")),
        goal_status: type === "therapy_goal" ? (String(f.get("goal_status")) as never) : null, shared_with_parent: f.get("shared") === "on",
      }, existing?.id);
      setBusy(false);
      if (!r.ok) { toast(r.error, "error"); return; }
      toast(t("Note saved", "Na-save ang tala")); if (!existing) form.reset(); onDone?.(); router.refresh();
    }}>
      <div><label className="label" htmlFor={`nt-${existing?.id ?? "new"}`}>{t("Type", "Uri")}</label>
        <select id={`nt-${existing?.id ?? "new"}`} className="input" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(NOTE_TYPES).map(([k, l]) => <option key={k} value={k}>{l[lang]}</option>)}</select></div>
      <div><label className="label" htmlFor={`nd-${existing?.id ?? "new"}`}>{t("Date", "Petsa")}</label><input id={`nd-${existing?.id ?? "new"}`} name="session_date" type="date" required className="input" defaultValue={existing?.session_date ?? new Date().toISOString().slice(0, 10)} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor={`nti-${existing?.id ?? "new"}`}>{t("Title", "Titulo")}</label><input id={`nti-${existing?.id ?? "new"}`} name="title" required maxLength={160} className="input" defaultValue={existing?.title ?? ""} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor={`nb-${existing?.id ?? "new"}`}>{t("Note", "Tala")}</label><textarea id={`nb-${existing?.id ?? "new"}`} name="body" required maxLength={8000} className="input min-h-32" defaultValue={existing?.body ?? ""} /></div>
      {type === "therapy_goal" && <div><label className="label" htmlFor={`ng-${existing?.id ?? "new"}`}>{t("Goal status", "Status ng layunin")}</label>
        <select id={`ng-${existing?.id ?? "new"}`} name="goal_status" className="input" defaultValue={existing?.goal_status ?? "active"}><option value="active">{t("Active", "Aktibo")}</option><option value="achieved">{t("Achieved", "Naabot")}</option><option value="paused">{t("Paused", "Naka-pause")}</option><option value="discontinued">{t("Discontinued", "Itinigil")}</option></select></div>}
      <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="shared" defaultChecked={existing?.shared_with_parent ?? false} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{t("Share this note with the parent", "Ibahagi ang talang ito sa magulang")}</label>
      <div className="sm:col-span-2"><Button type="submit" loading={busy}>{existing ? t("Save changes", "I-save") : t("Add note", "Idagdag ang tala")}</Button></div>
    </form>
  );
}

export function NoteItem({ lang, shareId, note }: { lang: Lang; shareId: string; note: Note }) {
  const fil = lang === "fil";
  const [edit, setEdit] = useState(false);
  const router = useRouter();
  const toast = useToast();
  if (edit) return <div className="rounded-2xl border border-line p-3"><NoteEditor lang={lang} shareId={shareId} existing={note} onDone={() => setEdit(false)} /><Button variant="ghost" className="mt-2" onClick={() => setEdit(false)}>{fil ? "Kanselahin" : "Cancel"}</Button></div>;
  return (
    <div className="rounded-2xl border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{note.title}</p>
        <span className="text-xs text-muted">{NOTE_TYPES[note.note_type]?.[lang]}{note.goal_status ? ` · ${note.goal_status}` : ""} · {note.shared_with_parent ? (fil ? "Nakikita ng magulang" : "Visible to parent") : (fil ? "Pribado" : "Private")}</span>
      </div>
      <p className="text-xs text-muted">{new Date(note.session_date).toLocaleDateString("en-PH", { dateStyle: "medium" })}</p>
      <p className="mt-2 whitespace-pre-line text-sm">{note.body}</p>
      <div className="mt-2 flex gap-2">
        <Button variant="tertiary" onClick={() => setEdit(true)}>{fil ? "I-edit" : "Edit"}</Button>
        <ConfirmButton className="btn-ghost text-red-700" message={fil ? "Burahin ang tala?" : "Delete this note?"} onConfirm={async () => { const r = await deleteProNote(note.id, shareId); if (!r.ok) toast(r.error, "error"); else router.refresh(); }}>{fil ? "Burahin" : "Delete"}</ConfirmButton>
      </div>
    </div>
  );
}
