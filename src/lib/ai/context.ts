import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFromBirthday } from "@/lib/utils";
import { regressionFlags } from "@/lib/data";

type Row = Record<string, unknown>;

/** Build a compact, labelled summary of authorised child data for the assistant. RLS applies. */
export async function buildChildContext(supabase: SupabaseClient, childId: string): Promise<string | null> {
  const { data: child } = await supabase.from("child_profiles").select("*").eq("id", childId).maybeSingle();
  if (!child) return null;
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const q = (t: string, cols: string, order: string, limit = 30) => supabase.from(t).select(cols).eq("child_id", childId).order(order, { ascending: false }).limit(limit);
  const [prefs, sensory, words, milestones, behavior, calming, emotions, meals, acts, therapy, allergies, sleep, regressions] = await Promise.all([
    q("child_preferences", "kind,category,value", "created_at", 60),
    q("sensory_profiles", "sense,response,description", "created_at", 40),
    q("vocabulary_records", "word,mode,word_type,language,first_used", "first_used", 40),
    q("developmental_milestones", "title,category,status,assistance_level,updated_at", "updated_at", 40),
    supabase.from("behavior_events").select("behavior_type,occurred_at,intensity,possible_triggers,what_helped,uncertain,abc_observations(antecedent,behavior,consequence)").eq("child_id", childId).gte("occurred_at", since30).order("occurred_at", { ascending: false }).limit(25),
    q("calming_strategies", "kind,title,effectiveness", "created_at", 30),
    supabase.from("emotion_records").select("emotion,reported_by,recorded_at").eq("child_id", childId).gte("recorded_at", since30).limit(60),
    supabase.from("feeding_observations").select("meal_type,foods_accepted,foods_refused,occurred_at").eq("child_id", childId).gte("occurred_at", since30).order("occurred_at", { ascending: false }).limit(15),
    supabase.from("activity_completions").select("completed_at,engagement,activity_library(title)").eq("child_id", childId).order("completed_at", { ascending: false }).limit(10),
    q("therapy_profiles", "therapy_type,goals,active", "created_at", 10),
    supabase.from("child_medical_records").select("title,allergy_confirmation,severity").eq("child_id", childId).eq("record_type", "allergy"),
    supabase.from("sleep_records").select("sleep_type,start_at,end_at,night_wakings").eq("child_id", childId).gte("start_at", since30).limit(40),
    regressionFlags(supabase, childId),
  ]);
  const rows = (r: { data: unknown }) => (r.data ?? []) as Row[];
  const lines: string[] = [];
  lines.push(`Child: ${child.name}, age ${ageFromBirthday(child.birthday).label}.`);
  if (child.reported_diagnosis) lines.push(`Parent-reported diagnosis (not verified by LittleSteps): ${child.reported_diagnosis}`);
  if (child.communication_abilities) lines.push(`Communication (parent description): ${child.communication_abilities}`);
  if (child.developmental_goals) lines.push(`Developmental goals: ${child.developmental_goals}`);
  if (child.current_therapies) lines.push(`Current therapies: ${child.current_therapies}`);
  const group = (kind: string) => rows(prefs).filter((p) => p.kind === kind).map((p) => `${p.category}: ${p.value}`).join("; ");
  if (group("like")) lines.push(`Likes: ${group("like")}`);
  if (group("dislike")) lines.push(`Dislikes/sensitivities: ${group("dislike")}`);
  if (group("helps")) lines.push(`What helps: ${group("helps")}`);
  if (rows(sensory).length) lines.push(`Sensory profile: ${rows(sensory).map((s) => `${s.sense} ${s.response}: ${s.description}`).join("; ")}`);
  if (rows(words).length) lines.push(`Words/signs recorded (${rows(words).length}): ${rows(words).slice(0, 25).map((w) => `${w.word} (${w.mode})`).join(", ")}`);
  if (rows(milestones).length) lines.push(`Milestones (parent-tracked status): ${rows(milestones).map((m) => `${m.title} [${m.category}] = ${m.status}`).join("; ")}`);
  if (regressions.length) lines.push(`POSSIBLE REGRESSION FLAGS (status recorded moving backwards): ${regressions.map((r) => `${r.title}: ${r.from} → ${r.to} on ${r.on}`).join("; ")}`);
  if (rows(behavior).length) lines.push(`Behavior observations, last 30 days (${rows(behavior).length}): ${rows(behavior).slice(0, 12).map((b) => {
    const abc = (Array.isArray(b.abc_observations) ? b.abc_observations[0] : b.abc_observations) as Row | undefined;
    return `${String(b.occurred_at).slice(0, 10)} ${b.behavior_type}${b.intensity ? ` intensity ${b.intensity}/5` : ""}${abc?.antecedent ? `; before: ${abc.antecedent}` : ""}${b.possible_triggers ? `; parent's possible triggers: ${b.possible_triggers}` : ""}${b.what_helped ? `; helped: ${b.what_helped}` : ""}${b.uncertain ? " (parent marked uncertain)" : ""}`;
  }).join(" | ")}`);
  if (rows(calming).length) lines.push(`Calming profile: ${rows(calming).map((c) => `${c.kind}: ${c.title}${c.effectiveness ? ` (${c.effectiveness}/5)` : ""}`).join("; ")}`);
  if (rows(emotions).length) {
    const counts: Record<string, number> = {};
    rows(emotions).forEach((e) => (counts[String(e.emotion)] = (counts[String(e.emotion)] ?? 0) + 1));
    lines.push(`Emotions recorded last 30 days: ${Object.entries(counts).map(([k, v]) => `${k} ×${v}`).join(", ")}`);
  }
  if (rows(meals).length) lines.push(`Recent meals: ${rows(meals).slice(0, 8).map((m) => `${m.meal_type} accepted ${m.foods_accepted ?? "-"} refused ${m.foods_refused ?? "-"}`).join("; ")}`);
  if (rows(allergies).length) lines.push(`Allergies: ${rows(allergies).map((a) => `${a.title} (${a.allergy_confirmation ?? "unspecified"})`).join("; ")}`);
  if (rows(sleep).length) {
    const nights = rows(sleep).filter((s) => s.sleep_type === "night" && s.end_at);
    const avg = nights.length ? nights.reduce((s, n) => s + (Date.parse(String(n.end_at)) - Date.parse(String(n.start_at))) / 3600000, 0) / nights.length : 0;
    lines.push(`Sleep last 30 days: ${nights.length} nights logged${avg ? `, average ${avg.toFixed(1)}h` : ""}, ${rows(sleep).reduce((s, n) => s + (Number(n.night_wakings) || 0), 0)} night wakings recorded.`);
  }
  if (rows(acts).length) lines.push(`Recent activities: ${rows(acts).map((a) => `${(a.activity_library as Row | null)?.title}${a.engagement ? ` (engagement ${a.engagement}/5)` : ""}`).join("; ")}`);
  if (rows(therapy).length) lines.push(`Therapy goals (as entered): ${rows(therapy).filter((t) => t.active).map((t) => `${t.therapy_type}: ${t.goals ?? "-"}`).join("; ")}`);
  return lines.join("\n");
}

export type KbSource = { id: string; title: string; slug: string; type: string; review_status: string; url: string | null; publisher: string | null; excerpt: string };

/** Retrieve published, approved-for-display knowledge base entries relevant to the question. */
export async function retrieveSources(supabase: SupabaseClient, question: string): Promise<KbSource[]> {
  const terms = question.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 3).slice(0, 12);
  if (!terms.length) return [];
  const { data } = await supabase.from("educational_content").select("id,title,slug,content_type,summary,body,sections,sources,review_status")
    .eq("status", "published").textSearch("search", terms.join(" | "), { config: "english" }).limit(4);
  return (data ?? []).map((d) => {
    const src = ((d.sources ?? []) as { url: string; publisher: string }[])[0];
    const text = d.body ?? Object.values((d.sections ?? {}) as Record<string, string>).join(" ");
    return { id: d.id, title: d.title, slug: d.slug, type: d.content_type, review_status: d.review_status, url: src?.url ?? null, publisher: src?.publisher ?? null, excerpt: `${d.summary ?? ""} ${text}`.slice(0, 1800) };
  });
}
