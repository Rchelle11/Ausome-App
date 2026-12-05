import Link from "next/link";
import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { countBy, countByDay } from "@/lib/aggregate";
import { optionLabel, MODULES } from "@/lib/modules";
import { PageHeader, StatCard } from "@/components/ui/server";
import { Alert, Badge } from "@/components/ui";
import { SimpleBar, SimplePie } from "@/components/charts";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";

export const metadata = { title: "CalmSteps" };

export default async function CalmStepsPage({ searchParams }: { searchParams: Promise<{ add?: string; tab?: string }> }) {
  const { add, tab } = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [events, calming, guides, edit] = await Promise.all([
    loadRecords(supabase, "behavior_events", child.id, "occurred_at", { select: "*, abc_observations(antecedent,behavior,consequence,uncertain)" }),
    loadRecords(supabase, "calming_strategies", child.id, "created_at"),
    supabase.from("educational_content").select("slug,title,summary,review_status").eq("content_type", "calm_guide").eq("status", "published").order("title"),
    canEdit(child, "behavior"),
  ]);
  const last30 = events.filter((e) => Date.parse(String(e.occurred_at)) > Date.now() - 30 * 86400000);
  const daily = countByDay(last30, "occurred_at", 30);
  const byType = countBy(last30, "behavior_type", (v) => optionLabel(MODULES.behavior, "behavior_type", v));
  const byHour = Array.from({ length: 6 }, (_, i) => ({ period: ["12–4am", "4–8am", "8am–12", "12–4pm", "4–8pm", "8pm–12"][i], count: last30.filter((e) => Math.floor(new Date(String(e.occurred_at)).getHours() / 4) === i).length }));
  const helped = calming.filter((c) => c.kind === "strategy" || c.kind === "comfort_item").sort((a, b) => Number(b.effectiveness ?? 0) - Number(a.effectiveness ?? 0)).slice(0, 5);
  const triggers = calming.filter((c) => c.kind === "trigger");

  return (
    <div>
      <PageHeader title="CalmSteps" emoji="💜" subtitle="Observe behavior with curiosity, notice patterns, and find calm, child-centred support." />
      <Link href="/help-now" className="mb-5 flex items-center gap-3 rounded-[var(--radius-card)] bg-lavender p-4 text-white shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5"><span className="text-3xl" aria-hidden>🧭</span><span><span className="block font-semibold">What to do right now?</span><span className="block text-sm opacity-90">Hitting, tantrums, crying, biting, meltdowns and more — quick steps.</span></span></Link>
      <div className="mb-5 space-y-2">
        <Alert tone="danger" title="If your child is in danger">If your child is seriously hurt, has trouble breathing, has a seizure, or may have swallowed something harmful, call 911 (Philippines) or your local emergency number now. This is a medical emergency, not a behavior problem.</Alert>
        <Alert>LittleSteps never decides why a behavior happened. Your notes on possible triggers are observations, and you can mark anything as uncertain. For self-injury or aggression, ask a professional for an individualised plan.</Alert>
      </div>
      <TabPanels initial={tab ?? (add === "behavior" ? "log" : undefined)} tabs={[
        { value: "log", label: "Behavior log (ABC)", content: <RecordManager moduleKey="behavior" childId={child.id} records={events} canEdit={edit} flatten="abc" autoOpen={add === "behavior"} /> },
        { value: "patterns", label: "Patterns", content: (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Events (30 days)" value={last30.length} />
              <StatCard label="Avg intensity" value={last30.some((e) => e.intensity) ? (last30.reduce((s, e) => s + (Number(e.intensity) || 0), 0) / last30.filter((e) => e.intensity).length).toFixed(1) : "—"} tone="bg-pink" />
              <StatCard label="Marked uncertain" value={last30.filter((e) => e.uncertain).length} tone="bg-amber-50" />
              <StatCard label="Avg duration" value={last30.some((e) => e.duration_min) ? `${Math.round(last30.reduce((s, e) => s + (Number(e.duration_min) || 0), 0) / last30.filter((e) => e.duration_min).length)} min` : "—"} tone="bg-sky" />
            </div>
            <div className="card"><h3 className="h2 mb-3">Frequency (last 30 days)</h3><SimpleBar data={daily} xKey="day" bars={[{ key: "count", label: "Events" }]} /></div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="card"><h3 className="h2 mb-3">By type</h3><SimplePie data={byType} /></div>
              <div className="card"><h3 className="h2 mb-3">By time of day</h3><SimpleBar data={byHour} xKey="period" bars={[{ key: "count", label: "Events" }]} /></div>
            </div>
            <p className="text-xs text-muted">Patterns show when things were recorded, not why they happened. Share them with professionals supporting your child.</p>
          </div>
        ) },
        { value: "calming", label: "Calming profile", content: (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="card"><h3 className="mb-2 font-semibold">What has helped most</h3>{helped.length ? <ul className="space-y-1 text-sm">{helped.map((h) => <li key={h.id}>🌿 {String(h.title)} {h.effectiveness ? <span className="text-muted">({String(h.effectiveness)}/5)</span> : null}</li>)}</ul> : <p className="text-sm text-muted">Add strategies below.</p>}</div>
              <div className="card"><h3 className="mb-2 font-semibold">Known distress triggers</h3>{triggers.length ? <ul className="space-y-1 text-sm">{triggers.map((h) => <li key={h.id}>⚠️ {String(h.title)}</li>)}</ul> : <p className="text-sm text-muted">None recorded.</p>}</div>
            </div>
            <RecordManager moduleKey="calming" childId={child.id} records={calming} canEdit={edit} />
          </div>
        ) },
        { value: "guides", label: "Parent guides", content: (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(guides.data ?? []).map((g) => (
              <Link key={g.slug} href={`/calmsteps/guides/${g.slug}`} className="card p-4 transition hover:-translate-y-0.5">
                <p className="font-semibold">{g.title}</p><p className="mt-1 text-sm text-muted">{g.summary}</p>
                <div className="mt-2">{g.review_status === "approved" ? <Badge tone="sage">Professionally reviewed</Badge> : <Badge tone="gray">Awaiting professional review</Badge>}</div>
              </Link>
            ))}
          </div>
        ) },
      ]} />
    </div>
  );
}
