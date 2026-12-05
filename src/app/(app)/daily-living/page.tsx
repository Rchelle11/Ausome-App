import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { DAILY_SKILLS, ASSISTANCE } from "@/lib/modules";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/server";
import { Badge, ProgressBar } from "@/components/ui";
import { SimpleLine } from "@/components/charts";
import { RecordManager } from "@/components/records/RecordManager";

export const metadata = { title: "Daily Living" };
const LEVEL: Record<string, number> = { full: 1, partial: 2, minimal: 3, none: 4 };

export default async function DailyLivingPage() {
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [records, edit] = await Promise.all([loadRecords(supabase, "daily_living_records", child.id, "recorded_on"), canEdit(child, "daily_living")]);
  const latest = DAILY_SKILLS.map((s) => ({ skill: s, rec: records.find((r) => r.skill === s.value) }));
  const trendSkills = DAILY_SKILLS.filter((s) => records.some((r) => r.skill === s.value)).slice(0, 4);
  const dates = [...new Set(records.map((r) => String(r.recorded_on)))].sort().slice(-12);
  const trend = dates.map((d) => {
    const row: Record<string, string | number> = { date: formatDate(d, { month: "short", day: "numeric" }) };
    for (const s of trendSkills) { const r = records.find((x) => x.skill === s.value && x.recorded_on === d); if (r) row[s.value] = LEVEL[String(r.assistance_level)]; }
    return row;
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Daily Living" emoji="👕" subtitle="Small steps toward independence, recorded by level of assistance." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {latest.map(({ skill, rec }) => (
          <div key={skill.value} className="card p-4">
            <p className="text-sm font-semibold">{skill.label}</p>
            {rec ? <>
              <div className="my-2"><ProgressBar value={LEVEL[String(rec.assistance_level)]} max={4} color="bg-[#7FB08A]" /></div>
              <Badge tone="sage">{ASSISTANCE.find((a) => a.value === rec.assistance_level)?.label}</Badge>
              <p className="mt-1 text-xs text-muted">Last recorded {formatDate(String(rec.recorded_on))}</p>
            </> : <p className="mt-2 text-xs text-muted">Not recorded yet</p>}
          </div>
        ))}
      </div>
      {trend.length > 1 && <div className="card"><h3 className="h2 mb-1">Progress over time</h3><p className="mb-3 text-xs text-muted">1 = full assistance · 4 = independent</p><SimpleLine data={trend} xKey="date" yMax={4} lines={trendSkills.map((s) => ({ key: s.value, label: s.label }))} /></div>}
      <RecordManager moduleKey="dailyLiving" childId={child.id} records={records} canEdit={edit} />
    </div>
  );
}
