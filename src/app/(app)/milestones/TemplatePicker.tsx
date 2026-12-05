"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Check, BookMarked } from "lucide-react";
import { MILESTONE_TEMPLATES, CDC_SOURCE, CDC_URL } from "@/lib/milestone-templates";
import { MILESTONE_CATEGORIES } from "@/lib/modules";
import { saveRecord } from "@/lib/actions/records";
import { Alert, Badge, Modal, Spinner, useToast } from "@/components/ui";

export function TemplatePicker({ childId, existing, ageMonths }: { childId: string; existing: string[]; ageMonths: number }) {
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const router = useRouter();
  const toast = useToast();
  const list = useMemo(() => MILESTONE_TEMPLATES.filter((t) => !cat || t.category === cat)
    .sort((a, b) => Math.abs(a.months - ageMonths) - Math.abs(b.months - ageMonths)), [cat, ageMonths]);

  return (
    <>
      <button className="btn-soft" onClick={() => setOpen(true)}><BookMarked className="h-4 w-4" />Add from reference list</button>
      <Modal open={open} onClose={() => { setOpen(false); router.refresh(); }} title="Milestone reference list" wide>
        <Alert>
          These are <strong>developmental monitoring</strong> prompts from the <a className="underline" href={CDC_URL} target="_blank" rel="noreferrer">{CDC_SOURCE}</a> checklists, which describe what most children (about 75%) do by a given age.
          They are not a screening test or diagnosis, and you can track skills in any order — your child does not need to follow a fixed sequence.
        </Alert>
        <select className="input my-3" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          <option value="">All categories (closest to current age first)</option>
          {MILESTONE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <ul className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
          {list.map((t) => {
            const has = existing.includes(t.title) || added.includes(t.title);
            return (
              <li key={t.title} className="flex items-center gap-3 rounded-2xl bg-cream p-3">
                <div className="flex-1 text-sm">
                  <p className="font-medium">{t.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1"><Badge>{MILESTONE_CATEGORIES.find((c) => c.value === t.category)?.label}</Badge><Badge tone="gray">{t.age}</Badge></div>
                </div>
                <button className="btn-soft min-h-9 px-3" disabled={has || busy === t.title} aria-label={has ? "Added" : `Add ${t.title}`} onClick={async () => {
                  setBusy(t.title);
                  const r = await saveRecord("milestones", childId, { title: t.title, category: t.category, status: "not_yet", age_reference: t.age, age_reference_source: t.source ?? CDC_SOURCE });
                  setBusy(null);
                  if (!r.ok) return toast(r.error, "error");
                  setAdded((a) => [...a, t.title]);
                }}>{busy === t.title ? <Spinner /> : has ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </>
  );
}
