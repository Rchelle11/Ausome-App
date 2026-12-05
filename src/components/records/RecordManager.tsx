"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Pencil, Plus, Search, Trash2, HelpCircle } from "lucide-react";
import { getModule, optionLabel, type ModuleConfig } from "@/lib/modules";
import { deleteRecord } from "@/lib/actions/records";
import { formatDate, formatDateTime, cn } from "@/lib/utils";
import { Badge, ConfirmButton, EmptyState, Modal, useToast } from "@/components/ui";
import { RecordForm } from "./RecordForm";
import { SignedMedia } from "./media";

type Rec = Record<string, unknown> & { id: string };

function displayValue(mod: ModuleConfig, name: string, value: unknown): string {
  const f = mod.fields.find((x) => x.name === name);
  if (value === null || value === undefined || value === "") return "";
  if (!f) return String(value);
  switch (f.type) {
    case "select": return optionLabel(mod, name, value);
    case "datetime": return formatDateTime(String(value));
    case "date": return formatDate(String(value));
    case "checkbox": return value ? "Yes" : "No";
    case "rating": return `${value} / ${f.max ?? 5}`;
    default: return String(value);
  }
}

export function RecordManager({ moduleKey, childId, records, canEdit, title, presets, addLabel, limit, flatten, autoOpen }: {
  moduleKey: string;
  childId: string;
  records: Rec[];
  canEdit: boolean;
  title?: string;
  presets?: Record<string, unknown>;
  addLabel?: string;
  limit?: number;
  /** behavior events carry their ABC observation in a nested relation */
  flatten?: "abc";
  /** open the add form immediately (dashboard quick actions) */
  autoOpen?: boolean;
}) {
  const mod = getModule(moduleKey)!;
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("");
  const [editing, setEditing] = useState<Rec | null>(null);
  const [adding, setAdding] = useState(Boolean(autoOpen && canEdit));
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => {
    const flat = records.map((r) => {
      if (flatten === "abc") {
        const abc = (Array.isArray(r.abc_observations) ? r.abc_observations[0] : r.abc_observations) as Record<string, unknown> | undefined;
        return { ...r, antecedent: abc?.antecedent ?? null, behavior: abc?.behavior ?? null, consequence: abc?.consequence ?? null } as Rec;
      }
      return r;
    });
    const q = query.trim().toLowerCase();
    return flat
      .filter((r) => !filter || r[mod.filterField ?? ""] === filter)
      .filter((r) => !q || mod.fields.some((f) => displayValue(mod, f.name, r[f.name]).toLowerCase().includes(q)));
  }, [records, query, filter, mod, flatten]);

  const filterOptions = mod.filterField ? mod.fields.find((f) => f.name === mod.filterField)?.options ?? [] : [];
  const visible = limit ? rows.slice(0, limit) : rows;
  const close = () => { setAdding(false); setEditing(null); router.refresh(); };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="h2">{title ?? mod.title}</h2>
        {canEdit ? (
          <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />{addLabel ?? `Add ${mod.singular}`}</button>
        ) : (
          <Badge tone="gray">View only</Badge>
        )}
      </div>

      {records.length > 3 && (
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-9" placeholder={`Search ${mod.title.toLowerCase()}…`} value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search records" />
          </div>
          {filterOptions.length > 0 && (
            <select className="input sm:w-56" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter">
              <option value="">All</option>
              {filterOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState title={records.length ? "No matching records" : `No ${mod.title.toLowerCase()} yet`} hint={records.length ? "Try a different search or filter." : mod.emptyHint}
          action={canEdit && !records.length ? <button className="btn-soft" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />{addLabel ?? `Add ${mod.singular}`}</button> : undefined} />
      ) : (
        <ul className="space-y-2.5">
          {visible.map((r) => {
            const isOpen = open === r.id;
            const titleText = displayValue(mod, mod.titleField, r[mod.titleField]) || "(untitled)";
            const details = mod.fields.filter((f) => f.name !== mod.titleField && f.type !== "file" && displayValue(mod, f.name, r[f.name]));
            const files = mod.fields.filter((f) => f.type === "file" && r[f.name]);
            return (
              <li key={r.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold">{titleText}</span>
                      {r.uncertain === true && <Badge tone="amber"><HelpCircle className="h-3 w-3" />Uncertain</Badge>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      {r[mod.dateField] ? <span>{displayValue(mod, mod.dateField, r[mod.dateField]) || formatDateTime(String(r[mod.dateField]))}</span> : null}
                      {(mod.badgeFields ?? []).filter((b) => b !== mod.titleField && r[b] !== null && r[b] !== undefined && r[b] !== "").map((b) => (
                        <Badge key={b} tone={b === "source" && r[b] === "clinician" ? "sky" : "lavender"}>{displayValue(mod, b, r[b])}</Badge>
                      ))}
                    </div>
                  </button>
                  <ChevronDown className={cn("mt-1 h-5 w-5 shrink-0 text-muted transition", isOpen && "rotate-180")} aria-hidden />
                </div>
                {isOpen && (
                  <div className="mt-3 border-t border-[#f1edf7] pt-3">
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {details.map((f) => (
                        <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
                          <dt className="text-xs text-muted">{f.label}</dt>
                          <dd className="whitespace-pre-wrap">{displayValue(mod, f.name, r[f.name])}</dd>
                        </div>
                      ))}
                    </dl>
                    {files.map((f) => <div key={f.name} className="mt-3"><SignedMedia path={String(r[f.name])} alt={titleText} /></div>)}
                    {canEdit && (
                      <div className="mt-3 flex justify-end gap-2">
                        <button className="btn-soft min-h-9" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" />Edit</button>
                        <ConfirmButton className="btn-danger min-h-9" onConfirm={async () => {
                          const res = await deleteRecord(mod.key, childId, r.id);
                          if (res.ok) { toast("Deleted"); router.refresh(); } else toast(res.error, "error");
                        }}><Trash2 className="h-4 w-4" />Delete</ConfirmButton>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {limit && rows.length > limit && <p className="mt-2 text-center text-xs text-muted">Showing {limit} of {rows.length}</p>}

      <Modal open={adding || !!editing} onClose={() => { setAdding(false); setEditing(null); }} title={editing ? `Edit ${mod.singular}` : `Add ${mod.singular}`} wide={mod.fields.length > 8}>
        <RecordForm key={editing?.id ?? "new"} mod={mod} childId={childId} record={editing ?? undefined} presets={presets} onDone={close} onCancel={() => { setAdding(false); setEditing(null); }} />
      </Modal>
    </section>
  );
}
