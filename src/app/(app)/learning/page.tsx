import { redirect } from "next/navigation";
import { canEdit, getSession, requireChild } from "@/lib/session";
import { loadLibrary } from "@/lib/data";
import { countBy } from "@/lib/aggregate";
import { humanize } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/ui/server";
import { ActivityLibrary, type Activity, type Completion } from "@/components/ActivityLibrary";
import { SimplePie } from "@/components/charts";

export const metadata = { title: "Learning Activities" };
const CATS = ["colors", "shapes", "matching", "sorting", "memory", "puzzles", "object_recognition", "imitation", "turn_taking", "cause_effect", "pretend_play", "early_concepts", "custom"];

export default async function LearningPage({ searchParams }: { searchParams: Promise<{ activity?: string }> }) {
  const { activity } = await searchParams;
  const { supabase, appUser } = await getSession();
  const { child } = await requireChild();
  const [{ activities, completions }, edit, sensory] = await Promise.all([
    loadLibrary(supabase, "learning", child.id), canEdit(child, "activities"),
    activity ? supabase.from("activity_library").select("library").eq("id", activity).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (sensory.data?.library === "sensory") {
    redirect(`/sensory?tab=activities&activity=${activity}`);
  }
  const acts = activities as Activity[];
  const comps = completions as unknown as Completion[];
  const byCat = countBy(comps.map((c) => ({ cat: acts.find((a) => a.id === c.activity_id)?.category ?? "other" })), "cat", humanize);
  return (
    <div className="space-y-6">
      <PageHeader title="Learning & Play" emoji="🧩" subtitle="Playful activities to explore together. Follow your child's interests and stop when they've had enough." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Activities available" value={acts.length} />
        <StatCard label="Logged (all time)" value={comps.length} tone="bg-sage" />
        <StatCard label="This week" value={comps.filter((c) => Date.parse(c.completed_at) > Date.now() - 7 * 86400000).length} tone="bg-pink" />
        <div className="card col-span-2 p-3 md:col-span-1"><SimplePie data={byCat} height={120} /></div>
      </div>
      <ActivityLibrary library="learning" activities={acts} completions={comps} childId={child.id} canEdit={edit} isPremium={appUser.subscription_tier !== "free"} categories={CATS} openId={activity} />
    </div>
  );
}
