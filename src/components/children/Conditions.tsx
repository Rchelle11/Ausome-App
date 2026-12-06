"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { deleteCondition, saveCondition, type ConditionInput } from "@/lib/actions/conditions";
import { CONDITIONS, conditionLabel, INFO_STATUS } from "@/lib/conditions/text";
import { Alert, Badge, Button, ConfirmButton, EmptyState, Modal, useToast } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export type ConditionRow = {
  id: string; condition: string; other_label: string | null; info_status: string; assessment_date: string | null;
  professional_name: string | null; clinic_name: string | null; notes: string | null; document_id: string | null;
  document?: { file_name: string } | null;
};
type Doc = { id: string; file_name: string };

const EMPTY: ConditionInput = { condition: "asd", other_label: "", info_status: "parent_concern", assessment_date: "", professional_name: "", clinic_name: "", notes: "", document_id: "" };

export function Conditions({ childId, rows, docs, canEdit, lang, legacy }: {
  childId: string; rows: ConditionRow[]; docs: Doc[]; canEdit: boolean; lang: Lang; legacy?: string | null;
}) {
  const fil = lang === "fil";
  const [editing, setEditing] = useState<ConditionRow | "new" | null>(null);
  const router = useRouter();
  const toast = useToast();

  return (
    <div className="space-y-4">
      <Alert tone="info" title={fil ? "Ikaw ang naglalagay nito" : "You add these"}>
        {fil
          ? "Itala rito ang mga diagnosis, assessment na ginagawa pa, o mga napansin mo. Hindi kailanman maglalagay o magmumungkahi ang LittleSteps o ang AI ng diagnosis."
          : "Record diagnoses, assessments in progress, or concerns you have noticed. LittleSteps and its AI never add or suggest a diagnosis."}
      </Alert>

      {legacy && (
        <p className="rounded-2xl bg-cream p-3 text-sm">
          <span className="text-muted">{fil ? "Dati mong isinulat:" : "What you wrote before:"}</span> {legacy}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState title={fil ? "Wala pang naitala" : "Nothing recorded yet"}
          hint={fil ? "Opsyonal ito. Puwede mong iwanang blangko." : "This is optional. You can leave it empty."}
          action={canEdit ? <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" />{fil ? "Magdagdag" : "Add a condition"}</Button> : undefined} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map((r) => {
            const st = INFO_STATUS[r.info_status];
            return (
              <li key={r.id} className="card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{conditionLabel(r.condition, r.other_label, lang)}</h3>
                    {st && <Badge tone={st.tone} className="mt-1">{st.label[lang]}</Badge>}
                  </div>
                  {canEdit && (
                    <div className="flex gap-1">
                      <button className="rounded-full p-2 hover:bg-lavender-soft" aria-label={fil ? "I-edit" : "Edit"} onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></button>
                      <ConfirmButton className="rounded-full p-2 hover:bg-red-50" message={fil ? "Burahin ang talang ito?" : "Delete this record?"}
                        onConfirm={async () => { const res = await deleteCondition(childId, r.id); if (!res.ok) toast(res.error, "error"); else router.refresh(); }}>
                        <Trash2 className="h-4 w-4" aria-label={fil ? "Burahin" : "Delete"} />
                      </ConfirmButton>
                    </div>
                  )}
                </div>
                <dl className="mt-2 space-y-1 text-sm">
                  {r.assessment_date && <div><dt className="inline text-muted">{fil ? "Petsa: " : "Date: "}</dt><dd className="inline">{formatDate(r.assessment_date)}</dd></div>}
                  {r.professional_name && <div><dt className="inline text-muted">{fil ? "Propesyonal: " : "Professional: "}</dt><dd className="inline">{r.professional_name}</dd></div>}
                  {r.clinic_name && <div><dt className="inline text-muted">{fil ? "Clinic: " : "Clinic: "}</dt><dd className="inline">{r.clinic_name}</dd></div>}
                  {r.document && <div><dt className="inline text-muted">{fil ? "Dokumento: " : "Document: "}</dt><dd className="inline">{r.document.file_name}</dd></div>}
                  {r.notes && <p className="whitespace-pre-wrap pt-1">{r.notes}</p>}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && rows.length > 0 && <Button variant="tertiary" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />{fil ? "Magdagdag" : "Add a condition"}</Button>}

      {editing && (
        <ConditionForm key={editing === "new" ? "new" : editing.id} childId={childId} row={editing === "new" ? null : editing} docs={docs} lang={lang}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast(fil ? "Na-save" : "Saved"); router.refresh(); }} />
      )}
    </div>
  );
}

function ConditionForm({ childId, row, docs, lang, onClose, onSaved }: {
  childId: string; row: ConditionRow | null; docs: Doc[]; lang: Lang; onClose: () => void; onSaved: () => void;
}) {
  const fil = lang === "fil";
  const [v, setV] = useState<ConditionInput>(row ? {
    condition: row.condition as ConditionInput["condition"], other_label: row.other_label ?? "", info_status: row.info_status as ConditionInput["info_status"],
    assessment_date: row.assessment_date ?? "", professional_name: row.professional_name ?? "", clinic_name: row.clinic_name ?? "",
    notes: row.notes ?? "", document_id: row.document_id ?? "",
  } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof ConditionInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Modal open onClose={onClose} title={row ? (fil ? "I-edit ang tala" : "Edit record") : (fil ? "Magdagdag ng tala" : "Add a condition")}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null);
        const res = await saveCondition(childId, v, row?.id);
        setBusy(false);
        if (!res.ok) setError(res.error); else onSaved();
      }}>
        <div>
          <label className="label" htmlFor="cond">{fil ? "Kondisyon" : "Condition"}</label>
          <select id="cond" className="input" value={v.condition} onChange={set("condition")} disabled={!!row}>
            {CONDITIONS.map((c) => <option key={c.key} value={c.key}>{c.label[lang]}</option>)}
          </select>
        </div>
        {v.condition === "other" && (
          <div>
            <label className="label" htmlFor="other">{fil ? "Pangalan ng kondisyon" : "Name of the condition"}</label>
            <input id="other" className="input" required maxLength={80} value={v.other_label ?? ""} onChange={set("other_label")} disabled={!!row} />
          </div>
        )}
        <fieldset>
          <legend className="label">{fil ? "Status" : "Status"}</legend>
          <div className="space-y-2">
            {Object.entries(INFO_STATUS).map(([k, s]) => (
              <label key={k} className={`flex cursor-pointer gap-3 rounded-2xl border p-3 ${v.info_status === k ? "border-lavender bg-lavender-soft/60" : "border-line"}`}>
                <input type="radio" name="info_status" value={k} checked={v.info_status === k} onChange={set("info_status")} className="mt-1" />
                <span><span className="font-medium">{s.label[lang]}</span><span className="block text-xs text-muted">{s.hint[lang]}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-muted">{fil ? "Opsyonal ang mga sumusunod." : "Everything below is optional."}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="adate">{fil ? "Petsa ng assessment o diagnosis" : "Assessment or diagnosis date"}</label>
            <input id="adate" type="date" className="input" max={today} value={v.assessment_date ?? ""} onChange={set("assessment_date")} />
          </div>
          <div>
            <label className="label" htmlFor="pro">{fil ? "Propesyonal" : "Professional"}</label>
            <input id="pro" className="input" maxLength={120} value={v.professional_name ?? ""} onChange={set("professional_name")} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="clinic">{fil ? "Clinic o ospital" : "Clinic or hospital"}</label>
            <input id="clinic" className="input" maxLength={160} value={v.clinic_name ?? ""} onChange={set("clinic_name")} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="doc">{fil ? "Kaugnay na dokumento" : "Related document"}</label>
          <select id="doc" className="input" value={v.document_id ?? ""} onChange={set("document_id")}>
            <option value="">{fil ? "Wala" : "None"}</option>
            {docs.map((d) => <option key={d.id} value={d.id}>{d.file_name}</option>)}
          </select>
          {docs.length === 0 && <p className="mt-1 text-xs text-muted">{fil ? "Mag-upload muna ng report sa Therapy → Documents." : "Upload a report first under Therapy → Documents."}</p>}
        </div>
        <div>
          <label className="label" htmlFor="cnotes">{fil ? "Mga tala" : "Notes"}</label>
          <textarea id="cnotes" className="input min-h-24" maxLength={2000} value={v.notes ?? ""} onChange={set("notes")} />
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>{fil ? "Kanselahin" : "Cancel"}</Button>
          <Button type="submit" loading={busy}>{fil ? "I-save" : "Save"}</Button>
        </div>
      </form>
    </Modal>
  );
}
