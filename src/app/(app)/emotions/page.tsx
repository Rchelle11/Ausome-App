import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { countBy } from "@/lib/aggregate";
import { optionLabel, MODULES, EMOTIONS } from "@/lib/modules";
import { PageHeader } from "@/components/ui/server";
import { SimpleBar, SimplePie } from "@/components/charts";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";
import { EmotionCards } from "./EmotionCards";

export const metadata = { title: "Emotions" };

export default async function EmotionsPage() {
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [records, calming, edit] = await Promise.all([
    loadRecords(supabase, "emotion_records", child.id, "recorded_at"),
    loadRecords(supabase, "calming_strategies", child.id, "effectiveness", { select: "id,title,kind,effectiveness" }),
    canEdit(child, "emotions"),
  ]);
  const last30 = records.filter((r) => Date.parse(String(r.recorded_at)) > Date.now() - 30 * 86400000);
  const byEmotion = countBy(last30, "emotion", (v) => optionLabel(MODULES.emotions, "emotion", v));
  const periods = ["Morning", "Afternoon", "Evening", "Night"];
  const byPeriod = periods.map((p, i) => {
    const row: Record<string, string | number> = { period: p };
    for (const e of EMOTIONS) row[e.value] = last30.filter((r) => { const h = new Date(String(r.recorded_at)).getHours(); return r.emotion === e.value && (i === 0 ? h >= 5 && h < 12 : i === 1 ? h >= 12 && h < 17 : i === 2 ? h >= 17 && h < 21 : h >= 21 || h < 5); }).length;
    return row;
  });
  return (
    <div>
      <PageHeader title="Emotions" emoji="😊" subtitle="Picture-based emotion communication and patterns over time." />
      <TabPanels tabs={[
        { value: "cards", label: "Emotion cards", content: <EmotionCards childId={child.id} canEdit={edit} helpers={calming.filter((c) => c.kind === "strategy" || c.kind === "comfort_item").map((c) => String(c.title))} /> },
        { value: "log", label: "Log", content: <RecordManager moduleKey="emotions" childId={child.id} records={records} canEdit={edit} addLabel="Add parent observation" /> },
        { value: "patterns", label: "Patterns", content: (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="card"><h3 className="h2 mb-3">Last 30 days</h3><SimplePie data={byEmotion} /></div>
            <div className="card"><h3 className="h2 mb-3">By time of day</h3><SimpleBar data={byPeriod} xKey="period" stacked bars={EMOTIONS.map((e) => ({ key: e.value, label: e.label }))} /></div>
            <p className="text-xs text-muted md:col-span-2">Child-selected and parent-observed feelings are both included. Patterns are observations, not conclusions.</p>
          </div>
        ) },
      ]} />
    </div>
  );
}
