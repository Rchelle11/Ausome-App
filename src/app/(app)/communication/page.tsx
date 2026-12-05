import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadRecords } from "@/lib/data";
import { countBy, countByMonth } from "@/lib/aggregate";
import { optionLabel, MODULES } from "@/lib/modules";
import { PageHeader, StatCard } from "@/components/ui/server";
import { Alert } from "@/components/ui";
import { SimpleBar, SimplePie } from "@/components/charts";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";
import { AacBoard, type Tile } from "@/components/AacBoard";

export const metadata = { title: "Speech & Communication" };

export default async function CommunicationPage({ searchParams }: { searchParams: Promise<{ add?: string; tab?: string }> }) {
  const { add, tab } = await searchParams;
  const { supabase } = await getSession();
  const { child } = await requireChild();
  const [words, logs, tilesRes, edit] = await Promise.all([
    loadRecords(supabase, "vocabulary_records", child.id, "first_used"),
    loadRecords(supabase, "communication_records", child.id, "observed_at"),
    supabase.from("aac_tiles").select("*").or(`child_id.is.null,child_id.eq.${child.id}`).eq("hidden", false),
    canEdit(child, "communication"),
  ]);
  const tiles = (tilesRes.data ?? []) as Tile[];
  const growth = countByMonth(words, "first_used", 6);
  const kinds = countBy(logs, "kind", (v) => optionLabel(MODULES.communication, "kind", v));

  const tabs = [
    { value: "aac", label: "AAC board", content: <AacBoard tiles={tiles} childId={child.id} canEdit={edit} /> },
    { value: "words", label: "Words & signs", content: <RecordManager moduleKey="vocabulary" childId={child.id} records={words} canEdit={edit} autoOpen={add === "vocabulary"} /> },
    { value: "log", label: "Communication log", content: <RecordManager moduleKey="communication" childId={child.id} records={logs} canEdit={edit} autoOpen={add === "communication"} /> },
    { value: "history", label: "Progress", content: (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Words & signs" value={words.length} tone="bg-lavender-soft" />
          <StatCard label="Spoken" value={words.filter((w) => w.mode === "spoken").length} tone="bg-pink" />
          <StatCard label="Sign / picture / AAC" value={words.filter((w) => ["sign", "picture", "aac"].includes(String(w.mode))).length} tone="bg-sky" />
          <StatCard label="Communication logs" value={logs.length} tone="bg-sage" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card"><h3 className="h2 mb-3">New words per month</h3><SimpleBar data={growth} xKey="month" bars={[{ key: "count", label: "New words" }]} /></div>
          <div className="card"><h3 className="h2 mb-3">Ways of communicating</h3><SimplePie data={kinds} /></div>
        </div>
      </div>
    ) },
  ];
  return (
    <div>
      <PageHeader title="Speech & Communication" emoji="🗣️" subtitle={`Every way ${child.name} communicates counts — sounds, gestures, pointing, signs, pictures, AAC and words.`} />
      <div className="mb-5"><Alert>Speech is not the only successful form of communication. Using AAC and pictures supports — and does not prevent — speech development. For speech concerns, consult a speech-language pathologist.</Alert></div>
      <TabPanels tabs={tabs} initial={tab ?? (add === "communication" ? "log" : add === "vocabulary" ? "words" : undefined)} />
    </div>
  );
}
