import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type TimelineItem = { id: string; kind: string; icon: string; title: string; at: string; href: string; source: "parent" | "clinician" };

const STATUS_RANK: Record<string, number> = { not_yet: 0, emerging: 1, with_support: 2, independent: 3 };

/** Merged recent activity across trackers, newest first. */
export async function recentTimeline(supabase: SupabaseClient, childId: string, limit = 12): Promise<TimelineItem[]> {
  const q = (table: string, cols: string, order: string) =>
    supabase.from(table).select(cols).eq("child_id", childId).order(order, { ascending: false }).limit(limit);
  const [journal, meals, behavior, emotions, sleep, milestones, words, comms] = await Promise.all([
    q("daily_journals", "id,title,occurred_at", "occurred_at"),
    q("feeding_observations", "id,meal_type,foods_offered,occurred_at", "occurred_at"),
    q("behavior_events", "id,behavior_type,occurred_at", "occurred_at"),
    q("emotion_records", "id,emotion,recorded_at", "recorded_at"),
    q("sleep_records", "id,sleep_type,start_at", "start_at"),
    supabase.from("milestone_observations").select("id,status,observed_on,created_at,source,developmental_milestones(title)").eq("child_id", childId).order("created_at", { ascending: false }).limit(limit),
    q("vocabulary_records", "id,word,created_at", "created_at"),
    q("communication_records", "id,description,observed_at", "observed_at"),
  ]);
  type Row = Record<string, unknown>;
  const rows = (r: { data: unknown }) => (r.data ?? []) as Row[];
  const items: TimelineItem[] = [
    ...rows(journal).map((r) => ({ id: `j${r.id}`, kind: "Journal", icon: "📝", title: String(r.title), at: String(r.occurred_at), href: "/tracker#journal", source: "parent" as const })),
    ...rows(meals).map((r) => ({ id: `m${r.id}`, kind: "Meal", icon: "🍽️", title: `${String(r.meal_type).replace(/^\w/, (c) => c.toUpperCase())}: ${r.foods_offered ?? ""}`, at: String(r.occurred_at), href: "/feeding", source: "parent" as const })),
    ...rows(behavior).map((r) => ({ id: `b${r.id}`, kind: "Behavior", icon: "💜", title: String(r.behavior_type).replace(/_/g, " "), at: String(r.occurred_at), href: "/calmsteps", source: "parent" as const })),
    ...rows(emotions).map((r) => ({ id: `e${r.id}`, kind: "Emotion", icon: "😊", title: `Felt ${r.emotion}`, at: String(r.recorded_at), href: "/emotions", source: "parent" as const })),
    ...rows(sleep).map((r) => ({ id: `s${r.id}`, kind: "Sleep", icon: "🌙", title: r.sleep_type === "nap" ? "Nap" : "Night sleep", at: String(r.start_at), href: "/sleep-health", source: "parent" as const })),
    ...rows(milestones).map((r) => ({ id: `o${r.id}`, kind: "Milestone", icon: "🌟", title: `${(r.developmental_milestones as Row | null)?.title ?? "Milestone"} — ${String(r.status).replace(/_/g, " ")}`, at: String(r.created_at), href: "/milestones", source: (r.source === "clinician" ? "clinician" : "parent") as "parent" | "clinician" })),
    ...rows(words).map((r) => ({ id: `w${r.id}`, kind: "Word", icon: "💬", title: `New word: “${r.word}”`, at: String(r.created_at), href: "/communication", source: "parent" as const })),
    ...rows(comms).map((r) => ({ id: `c${r.id}`, kind: "Communication", icon: "🗣️", title: String(r.description), at: String(r.observed_at), href: "/communication", source: "parent" as const })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** Milestones whose recorded status moved backwards in the last 120 days. */
export async function regressionFlags(supabase: SupabaseClient, childId: string) {
  const since = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
  const { data } = await supabase.from("milestone_observations")
    .select("id,status,previous_status,observed_on,developmental_milestones(title)")
    .eq("child_id", childId).gte("observed_on", since).not("previous_status", "is", null);
  return ((data ?? []) as Record<string, unknown>[])
    .filter((r) => STATUS_RANK[String(r.previous_status)] > STATUS_RANK[String(r.status)])
    .map((r) => ({ id: String(r.id), title: String((r.developmental_milestones as Record<string, unknown> | null)?.title ?? "Milestone"), from: String(r.previous_status), to: String(r.status), on: String(r.observed_on) }));
}

export function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

/** Load records for a module table, newest first. */
export async function loadRecords(supabase: SupabaseClient, table: string, childId: string, orderField: string, opts: { select?: string; limit?: number; since?: string; sinceField?: string } = {}) {
  let q = supabase.from(table).select(opts.select ?? "*").eq("child_id", childId).order(orderField, { ascending: false, nullsFirst: false }).limit(opts.limit ?? 500);
  if (opts.since) q = q.gte(opts.sinceField ?? orderField, opts.since);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as (Record<string, unknown> & { id: string })[];
}

export async function loadLibrary(supabase: SupabaseClient, library: "sensory" | "learning", childId: string) {
  const [acts, comps] = await Promise.all([
    supabase.from("activity_library").select("*").eq("library", library).order("title"),
    supabase.from("activity_completions").select("id,activity_id,completed_at,engagement,assistance_level,notes,activity_library!inner(library)").eq("child_id", childId).eq("activity_library.library", library).order("completed_at", { ascending: false }).limit(200),
  ]);
  return { activities: acts.data ?? [], completions: comps.data ?? [] };
}
