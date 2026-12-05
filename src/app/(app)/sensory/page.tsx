import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadLibrary, loadRecords } from "@/lib/data";
import { SENSES } from "@/lib/modules";
import { PageHeader } from "@/components/ui/server";
import { Alert, Badge } from "@/components/ui";
import { RecordManager } from "@/components/records/RecordManager";
import { TabPanels } from "@/components/TabPanels";
import { ActivityLibrary, type Activity, type Completion } from "@/components/ActivityLibrary";

export const metadata = { title: "Sensory Profile" };
const RESPONSE_TONE: Record<string, "pink" | "sage" | "sky" | "amber" | "red" | "lavender"> = { seeks: "sky", enjoys: "sage", avoids: "amber", discomfort: "red", preferred_environment: "lavender", helps: "pink" };

export default async function SensoryPage({ searchParams }: { searchParams: Promise<{ tab?: string; activity?: string }> }) {
  const { tab, activity } = await searchParams;
  const { supabase, appUser } = await getSession();
  const { child } = await requireChild();
  const [profile, obs, lib, edit, editAct] = await Promise.all([
    loadRecords(supabase, "sensory_profiles", child.id, "created_at"),
    loadRecords(supabase, "sensory_observations", child.id, "observed_at"),
    loadLibrary(supabase, "sensory", child.id),
    canEdit(child, "sensory"), canEdit(child, "activities"),
  ]);
  const overview = (
    <div className="grid gap-3 md:grid-cols-2">
      {SENSES.map((s) => {
        const items = profile.filter((p) => p.sense === s.value);
        return (
          <div key={s.value} className="card p-4">
            <p className="mb-2 font-semibold">{s.label}</p>
            {items.length === 0 ? <p className="text-sm text-muted">Nothing recorded yet.</p> : (
              <ul className="space-y-1.5">{items.map((i) => <li key={i.id} className="flex items-start gap-2 text-sm"><Badge tone={RESPONSE_TONE[String(i.response)]}>{String(i.response).replace(/_/g, " ")}</Badge><span>{String(i.description)}</span></li>)}</ul>
            )}
          </div>
        );
      })}
    </div>
  );
  return (
    <div>
      <PageHeader title="Sensory Profile" emoji="✨" subtitle={`Understand what ${child.name} seeks, enjoys and avoids across the senses.`} />
      <TabPanels initial={tab} tabs={[
        { value: "overview", label: "Overview", content: overview },
        { value: "profile", label: "Preferences", content: <RecordManager moduleKey="sensoryProfile" childId={child.id} records={profile} canEdit={edit} /> },
        { value: "observations", label: "Observations", content: <RecordManager moduleKey="sensoryObs" childId={child.id} records={obs} canEdit={edit} /> },
        { value: "activities", label: "Activity library", content: (
          <div className="space-y-4">
            <Alert>These are ideas to explore, not prescribed sensory interventions. Activities flagged “Professional guidance” should be discussed with an occupational therapist first.</Alert>
            <ActivityLibrary library="sensory" activities={lib.activities as Activity[]} completions={lib.completions as unknown as Completion[]} childId={child.id} canEdit={editAct} isPremium={appUser.subscription_tier !== "free"} categories={["tactile", "visual", "auditory", "movement", "body_awareness", "taste", "smell", "custom"]} openId={activity} />
          </div>
        ) },
      ]} />
    </div>
  );
}
