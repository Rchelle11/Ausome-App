import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { lastNDays, dayLabel } from "@/lib/aggregate";
import { PageHeader, StatCard } from "@/components/ui/server";
import { Alert } from "@/components/ui";
import { SimpleBar } from "@/components/charts";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";

export const metadata = { title: "Sleep & Health" };

export default async function SleepHealthPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [sleep, health, meds, editSleep, editHealth] = await Promise.all([
    loadRecords(supabase, "sleep_records", child.id, "start_at"),
    loadRecords(supabase, "health_records", child.id, "recorded_on"),
    loadRecords(supabase, "medication_records", child.id, "created_at"),
    canEdit(child, "sleep"), canEdit(child, "health"),
  ]);
  const hours = (r: Record<string, unknown>) => (r.end_at ? (Date.parse(String(r.end_at)) - Date.parse(String(r.start_at))) / 3600000 : 0);
  const chart = lastNDays(14).map((d) => ({
    day: dayLabel(d),
    night: +sleep.filter((r) => r.sleep_type === "night" && String(r.end_at ?? r.start_at).slice(0, 10) === d).reduce((s, r) => s + hours(r), 0).toFixed(1),
    nap: +sleep.filter((r) => r.sleep_type === "nap" && String(r.start_at).slice(0, 10) === d).reduce((s, r) => s + hours(r), 0).toFixed(1),
  }));
  const week = sleep.filter((r) => Date.parse(String(r.start_at)) > Date.now() - 7 * 86400000);
  const nights = week.filter((r) => r.sleep_type === "night" && r.end_at);
  return (
    <div>
      <PageHeader title="Sleep & Health" emoji="🌙" subtitle="Sleep, naps, health observations, medications and vaccinations." />
      <TabPanels initial={tab} tabs={[
        { value: "sleep", label: "Sleep", content: (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Avg night sleep (7d)" value={nights.length ? `${(nights.reduce((s, r) => s + hours(r), 0) / nights.length).toFixed(1)} h` : "—"} />
              <StatCard label="Naps (7d)" value={week.filter((r) => r.sleep_type === "nap").length} tone="bg-sky" />
              <StatCard label="Night wakings (7d)" value={week.reduce((s, r) => s + (Number(r.night_wakings) || 0), 0)} tone="bg-pink" />
              <StatCard label="Records" value={sleep.length} tone="bg-sage" />
            </div>
            <div className="card"><h3 className="h2 mb-3">Hours of sleep (14 days)</h3><SimpleBar data={chart} xKey="day" stacked bars={[{ key: "night", label: "Night", color: "#9B83C9" }, { key: "nap", label: "Nap", color: "#6FA3CF" }]} /></div>
            <RecordManager moduleKey="sleep" childId={child.id} records={sleep} canEdit={editSleep} />
          </div>
        ) },
        { value: "health", label: "Health journal", content: <RecordManager moduleKey="health" childId={child.id} records={health} canEdit={editHealth} /> },
        { value: "vaccinations", label: "Vaccinations", content: <RecordManager moduleKey="health" childId={child.id} records={health.filter((h) => h.record_type === "vaccination")} canEdit={editHealth} presets={{ record_type: "vaccination" }} title="Vaccination records" addLabel="Add vaccination" /> },
        { value: "medications", label: "Medications", content: (
          <div className="space-y-3">
            <Alert tone="warn">LittleSteps does not calculate, check or recommend medication doses. Always follow your doctor&apos;s or pharmacist&apos;s instructions.</Alert>
            <RecordManager moduleKey="medications" childId={child.id} records={meds} canEdit={editHealth} />
          </div>
        ) },
      ]} />
    </div>
  );
}
