"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { addPreference, deletePreference } from "@/lib/actions/children";
import { Badge, Spinner, useToast } from "@/components/ui";

export const PREF_GROUPS = {
  like: { title: "Likes & preferences", emoji: "💖", tone: "bg-pink", categories: [["foods", "Favorite foods"], ["toys", "Favorite toys"], ["people", "Favorite people"], ["songs", "Favorite songs"], ["cartoons", "Favorite cartoons"], ["activities", "Favorite activities"], ["places", "Favorite places"]] },
  dislike: { title: "Dislikes & sensitivities", emoji: "🌧️", tone: "bg-sky", categories: [["sounds", "Sounds"], ["textures", "Textures"], ["lights", "Lights"], ["smells", "Smells"], ["foods", "Food preferences"], ["clothing", "Clothing preferences"], ["environment", "Environmental discomforts"]] },
  helps: { title: "What helps my child", emoji: "🌿", tone: "bg-sage", categories: [["comfort_objects", "Favorite comfort objects"], ["calming_environment", "Preferred calming environment"], ["communication_method", "Preferred communication method"], ["routines", "Helpful routines"], ["enjoyed_activities", "Activities my child enjoys"]] },
} as const;

type Pref = { id: string; kind: string; category: string; value: string };

export function PreferenceGroup({ kind, childId, prefs, canEdit }: { kind: keyof typeof PREF_GROUPS; childId: string; prefs: Pref[]; canEdit: boolean }) {
  const g = PREF_GROUPS[kind];
  const router = useRouter();
  const toast = useToast();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const add = async (category: string) => {
    const value = (drafts[category] ?? "").trim();
    if (!value) return;
    setBusy(category);
    const res = await addPreference(childId, { kind, category, value });
    setBusy(null);
    if (!res.ok) return toast(res.error, "error");
    setDrafts((d) => ({ ...d, [category]: "" }));
    router.refresh();
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {g.categories.map(([cat, label]) => {
        const items = prefs.filter((p) => p.kind === kind && p.category === cat);
        return (
          <div key={cat} className="card">
            <h3 className="mb-2 font-semibold">{label}</h3>
            <div className="flex flex-wrap gap-2">
              {items.length === 0 && <span className="text-sm text-muted">Nothing added yet</span>}
              {items.map((p) => (
                <span key={p.id} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${g.tone}`}>
                  {p.value}
                  {canEdit && <button aria-label={`Remove ${p.value}`} className="rounded-full p-0.5 hover:bg-white/60" onClick={async () => {
                    const r = await deletePreference(p.id); if (!r.ok) toast(r.error, "error"); router.refresh();
                  }}><X className="h-3.5 w-3.5" /></button>}
                </span>
              ))}
            </div>
            {canEdit && (
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(cat); }}>
                <input className="input" placeholder={`Add ${label.toLowerCase()}`} value={drafts[cat] ?? ""} maxLength={200} onChange={(e) => setDrafts((d) => ({ ...d, [cat]: e.target.value }))} aria-label={`Add ${label}`} />
                <button className="btn-soft shrink-0 px-3" disabled={busy === cat || !(drafts[cat] ?? "").trim()} aria-label="Add">{busy === cat ? <Spinner /> : <Plus className="h-4 w-4" />}</button>
              </form>
            )}
          </div>
        );
      })}
      {!canEdit && <Badge tone="gray">View only</Badge>}
    </div>
  );
}
