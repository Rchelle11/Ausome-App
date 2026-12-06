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
import { Mascot } from "@/components/mascots/Mascot";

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
      <PageHeader title="CalmSteps" emoji="💜" mascot="cloud" mood="calm" subtitle="Observe with curiosity, notice patterns gently, and find calm, child-centred support. Every child communicates through behavior." />
      <Link href="/help-now" className="card-interactive group mb-5 flex items-center gap-4 bg-gradient-to-r from-sky via-white to-lavender-soft p-4">
        <Mascot kind="elephant" mood="calm" size={64} className="shrink-0" />
        <span className="min-w-0 flex-1"><span className="block text-lg font-extrabold">What to do right now?</span><span className="block text-sm text-muted">Hitting, tantrums, crying, biting, meltdowns and more — quick, calm steps.</span></span>
        <span className="text-2xl text-lavender-dark transition-transform group-hover:translate-x-0.5" aria-hidden>›</span>
      </Link>

      <section className="mb-5 grid gap-3 sm:grid-cols-3" aria-label="At a glance">
        <a href="#log" className="card-interactive flex items-center gap-3 bg-gradient-to-br from-lavender-soft to-white p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-2xl shadow-[var(--shadow-soft)]" aria-hidden>📝</span>
          <span><span className="block text-2xl font-extrabold leading-none">{last30.length}</span><span className="text-xs text-muted">observations in 30 days</span></span>
        </a>
        <div className="card flex items-center gap-3 bg-gradient-to-br from-sage to-white p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-2xl shadow-[var(--shadow-soft)]" aria-hidden>🌿</span>
          <span className="min-w-0"><span className="block truncate font-extrabold">{helped[0] ? String(helped[0].title) : "Add what helps"}</span><span className="text-xs text-muted">what has helped most</span></span>
        </div>
        <div className="card flex items-center gap-3 bg-gradient-to-br from-sky to-white p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-2xl shadow-[var(--shadow-soft)]" aria-hidden>🌧️</span>
          <span><span className="block text-2xl font-extrabold leading-none">{triggers.length}</span><span className="text-xs text-muted">things that may feel hard</span></span>
        </div>
      </section>

      <div className="mb-5 space-y-2">
        <div className="card flex items-start gap-3 bg-gradient-to-r from-pink to-white p-4 text-sm">
          <span className="text-2xl" aria-hidden>🚑</span>
          <p><strong>Safety first.</strong> If your child is seriously hurt, has trouble breathing, has a seizure, or may have swallowed something harmful, call <strong>911</strong> (Philippines) or your local emergency number now. This is a medical emergency, not a behavior problem.</p>
        </div>
        <Alert>LittleSteps never decides why a behavior happened. Your notes on possible triggers are observations, and you can mark anything as uncertain. For self-injury or aggression, ask a professional for an individualised plan.</Alert>
      </div>
      <div id="log" />
      <TabPanels initial={tab ?? (add === "behavior" ? "log" : undefined)} tabs={[
        { value: "log", label: "Behavior log (ABC)", content: <RecordManager moduleKey="behavior" childId={child.id} records={events} canEdit={edit} flatten="abc" autoOpen={add === "behavior"} /> },
        { value: "patterns", label: "Patterns", content: (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Events (30 days)" value={last30.length} />
              <StatCard label="Avg intensity" value={last30.some((e) => e.intensity) ? (last30.reduce((s, e) => s + (Number(e.intensity) || 0), 0) / last30.filter((e) => e.intensity).length).toFixed(1) : "—"} tone="bg-pink" />
              <StatCard label="Marked uncertain" value={last30.filter((e) => e.uncertain).length} tone="bg-sage" />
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
              <div className="card"><h3 className="mb-2 font-semibold">Things that may feel hard</h3>{triggers.length ? <ul className="space-y-1 text-sm">{triggers.map((h) => <li key={h.id}>🌧️ {String(h.title)}</li>)}</ul> : <p className="text-sm text-muted">None recorded.</p>}</div>
            </div>
            <RecordManager moduleKey="calming" childId={child.id} records={calming} canEdit={edit} />
          </div>
        ) },
        { value: "guides", label: "Parent guides", content: (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(guides.data ?? []).map((g) => (
              <Link key={g.slug} href={`/calmsteps/guides/${g.slug}`} className="card-interactive bg-gradient-to-br from-lavender-soft/70 to-white p-4">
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
