"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, Lock, Plus, Search, ShieldQuestion, Star, Trash2 } from "lucide-react";
import { logCompletion, createActivity, deleteActivity, deleteCompletion, type ActivityInput } from "@/lib/actions/activities";
import { Alert, Badge, ConfirmButton, EmptyState, Modal, Spinner, useToast } from "@/components/ui";
import { ASSISTANCE } from "@/lib/modules";
import { cn, formatDateTime, humanize } from "@/lib/utils";

export type Activity = {
  id: string; owner_id: string | null; library: string; category: string; title: string; description: string | null; objective: string | null;
  materials: string | null; instructions: string | null; duration_min: number | null; age_reference: string | null; difficulty: string | null;
  adaptations: string | null; safety_notes: string | null; needs_professional_guidance: boolean; review_status: string;
  reviewed_by_name: string | null; reviewer_credentials: string | null; is_premium: boolean;
};
export type Completion = { id: string; activity_id: string; completed_at: string; engagement: number | null; assistance_level: string | null; notes: string | null };

function ReviewBadge({ a }: { a: Activity }) {
  if (a.owner_id) return <Badge tone="cream">My activity</Badge>;
  if (a.review_status === "approved") return <Badge tone="sage"><CheckCircle2 className="h-3 w-3" />Reviewed{a.reviewed_by_name ? ` by ${a.reviewed_by_name}${a.reviewer_credentials ? `, ${a.reviewer_credentials}` : ""}` : ""}</Badge>;
  return <Badge tone="gray"><ShieldQuestion className="h-3 w-3" />Not yet professionally reviewed</Badge>;
}

export function ActivityLibrary({ library, activities, completions, childId, canEdit, isPremium, categories, openId }: {
  library: "sensory" | "learning"; activities: Activity[]; completions: Completion[]; childId: string; canEdit: boolean; isPremium: boolean; categories: string[]; openId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [diff, setDiff] = useState("");
  const [selected, setSelected] = useState<Activity | null>(activities.find((a) => a.id === openId) ?? null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState({ engagement: 0, assistance_level: "", notes: "" });

  const list = useMemo(() => activities.filter((a) =>
    (!cat || a.category === cat) && (!diff || a.difficulty === diff) &&
    (!q || `${a.title} ${a.description} ${a.category}`.toLowerCase().includes(q.toLowerCase()))), [activities, q, cat, diff]);
  const countFor = (id: string) => completions.filter((c) => c.activity_id === id).length;
  const locked = (a: Activity) => a.is_premium && !isPremium && !a.owner_id;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input className="input pl-9" placeholder="Search activities…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activities" /></div>
        <select className="input sm:w-48" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{categories.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</select>
        <select className="input sm:w-40" value={diff} onChange={(e) => setDiff(e.target.value)} aria-label="Difficulty"><option value="">Any difficulty</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="challenging">Challenging</option></select>
        <button className="btn-soft" onClick={() => setCreating(true)}><Plus className="h-4 w-4" />My own activity</button>
      </div>

      {list.length === 0 ? <EmptyState title="No activities match" hint="Try another search or category." /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((a) => (
            <button key={a.id} onClick={() => setSelected(a)} className={cn("card flex flex-col items-start gap-2 p-4 text-left transition hover:-translate-y-0.5", locked(a) && "opacity-70")}>
              <div className="flex w-full items-start justify-between gap-2"><p className="font-semibold">{a.title}</p>{locked(a) && <Lock className="h-4 w-4 shrink-0 text-muted" aria-label="Premium" />}</div>
              <p className="line-clamp-2 text-sm text-muted">{a.description}</p>
              <div className="mt-auto flex flex-wrap gap-1">
                <Badge>{humanize(a.category)}</Badge>
                {a.duration_min && <Badge tone="sky"><Clock className="h-3 w-3" />{a.duration_min} min</Badge>}
                {a.needs_professional_guidance && <Badge tone="amber"><AlertTriangle className="h-3 w-3" />Professional guidance</Badge>}
                {countFor(a.id) > 0 && <Badge tone="sage">Done {countFor(a.id)}×</Badge>}
              </div>
            </button>
          ))}
        </div>
      )}

      {!isPremium && (
        <div className="card flex flex-wrap items-center justify-between gap-3 bg-lavender-soft">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-lavender-dark" aria-hidden />
            <div>
              <p className="font-semibold">More activity ideas with LittleSteps Plus</p>
              <p className="text-sm text-muted">Plus adds the premium activity library. All the activities above stay free.</p>
            </div>
          </div>
          <Link href="/billing" className="btn-primary">Upgrade to Plus</Link>
        </div>
      )}

      <div className="card">
        <h3 className="h2 mb-3">Completion history</h3>
        {completions.length === 0 ? <p className="text-sm text-muted">Activities you log will appear here.</p> : (
          <ul className="divide-y divide-line">{completions.slice(0, 30).map((c) => {
            const a = activities.find((x) => x.id === c.activity_id);
            return (
              <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="flex-1"><p className="font-medium">{a?.title ?? "Activity"}</p><p className="text-xs text-muted">{formatDateTime(c.completed_at)}{c.engagement ? ` · engagement ${c.engagement}/5` : ""}{c.assistance_level ? ` · ${humanize(c.assistance_level)} assistance` : ""}</p>{c.notes && <p className="text-xs">{c.notes}</p>}</div>
                {canEdit && <ConfirmButton className="btn-ghost min-h-9 px-2" message="Delete this log?" onConfirm={async () => { await deleteCompletion(c.id); router.refresh(); }}><Trash2 className="h-4 w-4" /></ConfirmButton>}
              </li>
            );
          })}</ul>
        )}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected?.title ?? ""} wide>
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-1"><Badge>{humanize(selected.category)}</Badge>{selected.difficulty && <Badge tone="sky">{humanize(selected.difficulty)}</Badge>}{selected.age_reference && <Badge tone="cream">{selected.age_reference}</Badge>}<ReviewBadge a={selected} /></div>
            {selected.needs_professional_guidance && <Alert tone="warn" title="Professional guidance recommended">This activity can affect children very differently. Please discuss it with your child&apos;s occupational therapist or pediatrician before making it part of a routine. LittleSteps does not prescribe sensory interventions.</Alert>}
            {locked(selected) ? <Alert>This activity is part of the LittleSteps Plus library. Upgrade on the Plan & Billing page to use it.</Alert> : (
              <dl className="grid gap-3 sm:grid-cols-2">
                {([["description", "Description"], ["objective", "Objective"], ["materials", "Materials"], ["instructions", "Instructions"], ["adaptations", "Adaptations"], ["safety_notes", "Safety notes"]] as const).map(([k, l]) => selected[k] && (
                  <div key={k} className={k === "instructions" || k === "description" ? "sm:col-span-2" : ""}><dt className="text-xs font-semibold text-muted">{l}</dt><dd className="whitespace-pre-wrap">{selected[k]}</dd></div>
                ))}
                {selected.duration_min && <div><dt className="text-xs font-semibold text-muted">Suggested duration</dt><dd>{selected.duration_min} minutes</dd></div>}
              </dl>
            )}
            {canEdit && !locked(selected) && (
              <form className="space-y-3 rounded-2xl bg-cream p-4" onSubmit={async (e) => {
                e.preventDefault(); setBusy(true);
                const r = await logCompletion(childId, { activity_id: selected.id, engagement: log.engagement || null, assistance_level: (log.assistance_level || null) as never, notes: log.notes || null });
                setBusy(false);
                if (!r.ok) return toast(r.error, "error");
                toast("Activity logged"); setLog({ engagement: 0, assistance_level: "", notes: "" }); setSelected(null); router.refresh();
              }}>
                <p className="font-semibold">Log that you did this activity</p>
                <div className="flex items-center gap-1" role="radiogroup" aria-label="Engagement">
                  <span className="mr-2 text-xs text-muted">Engagement</span>
                  {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={log.engagement === n} aria-label={`${n}`} onClick={() => setLog({ ...log, engagement: n })} className="p-1"><Star className={cn("h-6 w-6", log.engagement >= n ? "fill-lavender text-lavender" : "text-[#d9d2e8]")} /></button>)}
                </div>
                <select className="input" value={log.assistance_level} onChange={(e) => setLog({ ...log, assistance_level: e.target.value })} aria-label="Assistance level"><option value="">Assistance level (optional)</option>{ASSISTANCE.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                <textarea className="input" rows={2} placeholder="Notes (optional)" value={log.notes} onChange={(e) => setLog({ ...log, notes: e.target.value })} aria-label="Notes" />
                <div className="flex justify-end gap-2">
                  {selected.owner_id && <ConfirmButton className="btn-danger" message="Delete this custom activity?" onConfirm={async () => { await deleteActivity(selected.id); setSelected(null); router.refresh(); }}>Delete activity</ConfirmButton>}
                  <button className="btn-primary" disabled={busy}>{busy && <Spinner />}Log activity</button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      <Modal open={creating} onClose={() => setCreating(false)} title="Add my own activity" wide>
        <NewActivityForm library={library} categories={categories} onDone={() => { setCreating(false); router.refresh(); }} />
      </Modal>
    </div>
  );
}

function NewActivityForm({ library, categories, onDone }: { library: "sensory" | "learning"; categories: string[]; onDone: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<Record<string, string>>({ category: categories[0] ?? "custom", difficulty: "easy" });
  const [busy, setBusy] = useState(false);
  const fields: [string, string, boolean?][] = [["title", "Title"], ["description", "Description", true], ["objective", "Objective", true], ["materials", "Materials", true], ["instructions", "Instructions", true], ["duration_min", "Duration (minutes)"], ["age_reference", "Age suitability"], ["adaptations", "Adaptations", true], ["safety_notes", "Safety notes", true]];
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const r = await createActivity({ library, ...v } as unknown as ActivityInput);
      setBusy(false);
      if (!r.ok) return toast(r.error, "error");
      toast("Activity added to your private library"); onDone();
    }}>
      <Alert>Private to your account. It will be labelled as your own activity, not a professionally reviewed one.</Alert>
      <div><label className="label" htmlFor="na-cat">Category</label><select id="na-cat" className="input" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{categories.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</select></div>
      <div><label className="label" htmlFor="na-diff">Difficulty</label><select id="na-diff" className="input" value={v.difficulty} onChange={(e) => setV({ ...v, difficulty: e.target.value })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="challenging">Challenging</option></select></div>
      {fields.map(([k, l, ta]) => (
        <div key={k} className={ta ? "sm:col-span-2" : ""}><label className="label" htmlFor={`na-${k}`}>{l}{k === "title" && " *"}</label>
          {ta ? <textarea id={`na-${k}`} rows={2} className="input" value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} /> : <input id={`na-${k}`} type={k === "duration_min" ? "number" : "text"} required={k === "title"} className="input" value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}
        </div>
      ))}
      <div className="flex justify-end sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy && <Spinner />}Add activity</button></div>
    </form>
  );
}
