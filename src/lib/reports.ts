import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFromBirthday, formatDate, formatDateTime, humanize } from "@/lib/utils";
import { regressionFlags } from "@/lib/data";
import type { Child } from "@/lib/session";

export const REPORT_TYPES = [
  { value: "summary", label: "Pediatrician visit summary" },
  { value: "milestones", label: "Developmental milestones" },
  { value: "communication", label: "Communication & speech" },
  { value: "behavior", label: "Behavior & CalmSteps (ABC)" },
  { value: "feeding", label: "Feeding & meals" },
  { value: "sleep_health", label: "Sleep & health" },
  { value: "therapy", label: "Therapy & activities" },
  { value: "daily_living", label: "Daily living skills" },
] as const;
export type ReportType = (typeof REPORT_TYPES)[number]["value"];
/** Basic reports are included in Free; the focused reports and insights are part of Plus. */
export const BASIC_REPORT_TYPES: readonly ReportType[] = ["summary", "milestones"];
export const isBasicReport = (t: string) => (BASIC_REPORT_TYPES as readonly string[]).includes(t);

type Row = Record<string, unknown>;
export type ChartSpec = { data: Record<string, string | number>[]; xKey: string; bars: { key: string; label: string }[] };
export type ReportSection = { heading: string; note?: string; kv?: [string, string][]; table?: { head: string[]; rows: string[][] }; chart?: ChartSpec; empty?: string };
export type ReportData = { type: ReportType; title: string; child: string; age: string; start: string; end: string; generatedAt: string; sections: ReportSection[]; isDemo: boolean };

const SRC = (s: unknown) => (s === "clinician" ? "Clinician entry" : "Parent-reported");
const s = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const tally = (rows: Row[], field: string) => {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(String(r[field]), (m.get(String(r[field])) ?? 0) + 1));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

export async function buildReport(supabase: SupabaseClient, child: Child, type: ReportType, start: string, end: string): Promise<ReportData> {
  const from = `${start}T00:00:00`;
  const toExcl = new Date(Date.parse(`${end}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const inRange = (table: string, cols: string, field: string, isDate = false) =>
    supabase.from(table).select(cols).eq("child_id", child.id).gte(field, isDate ? start : from).lt(field, isDate ? toExcl : `${toExcl}T00:00:00`).order(field, { ascending: true }).limit(1000)
      .then((r) => (r.data ?? []) as unknown as Row[]);
  const all = (table: string, cols: string, order: string) =>
    supabase.from(table).select(cols).eq("child_id", child.id).order(order, { ascending: true }).limit(500).then((r) => (r.data ?? []) as unknown as Row[]);

  const sections: ReportSection[] = [];
  const add = (sec: ReportSection) => sections.push(sec);

  const milestonesSection = async () => {
    const ms = await all("developmental_milestones", "title,category,status,assistance_level,age_reference,first_observed", "category");
    add({ heading: "Milestones being tracked", note: "Status is as recorded in LittleSteps. Age references are general guides (e.g., CDC 2022), not diagnostic thresholds.",
      table: ms.length ? { head: ["Milestone", "Area", "Status", "Assistance", "Reference"], rows: ms.map((m) => [s(m.title), humanize(String(m.category)), humanize(String(m.status)), humanize(s(m.assistance_level)), s(m.age_reference)]) } : undefined,
      empty: "No milestones tracked yet." });
    const flags = await regressionFlags(supabase, child.id);
    if (flags.length) add({ heading: "Possible regression — please discuss with your pediatrician", note: "These milestones were recorded at a lower status than before. This is not a diagnosis; a professional assessment is recommended.",
      table: { head: ["Milestone", "From", "To", "Recorded"], rows: flags.map((f) => [f.title, humanize(f.from), humanize(f.to), formatDate(f.on)]) } });
    const obs = await supabase.from("milestone_observations").select("status,previous_status,observed_on,source,developmental_milestones(title)").eq("child_id", child.id).gte("observed_on", start).lt("observed_on", toExcl).order("observed_on");
    const orows = (obs.data ?? []) as Row[];
    if (orows.length) add({ heading: "Status changes in this period", table: { head: ["Date", "Milestone", "Change", "Source"], rows: orows.map((o) => [formatDate(String(o.observed_on)), s((o.developmental_milestones as Row | null)?.title), `${o.previous_status ? humanize(String(o.previous_status)) + " → " : ""}${humanize(String(o.status))}`, SRC(o.source)]) } });
  };

  const communicationSection = async () => {
    const [words, comms, allWords] = await Promise.all([
      inRange("vocabulary_records", "word,language,word_type,mode,first_used", "first_used", true),
      inRange("communication_records", "kind,description,observed_at,successful", "observed_at"),
      supabase.from("vocabulary_records").select("id", { count: "exact", head: true }).eq("child_id", child.id),
    ]);
    add({ heading: "Communication overview", kv: [["Total words/signs recorded (all time)", String(allWords.count ?? 0)], ["New words/signs in this period", String(words.length)], ["Communication observations in this period", String(comms.length)]] });
    add({ heading: "New words and signs", table: words.length ? { head: ["First used", "Word", "Mode", "Language", "Type"], rows: words.map((w) => [formatDate(String(w.first_used)), s(w.word), humanize(String(w.mode)), String(w.language).toUpperCase(), humanize(String(w.word_type))]) } : undefined, empty: "No new words recorded in this period." });
    const byKind = tally(comms, "kind");
    add({ heading: "Communication observations by type", note: "All communication counts — gestures, signs, pictures and AAC as well as speech.", chart: byKind.length ? { data: byKind.map(([k, v]) => ({ kind: humanize(k), count: v })), xKey: "kind", bars: [{ key: "count", label: "Observations" }] } : undefined, empty: "No communication observations in this period." });
  };

  const behaviorSection = async () => {
    const events = await inRange("behavior_events", "behavior_type,occurred_at,location,duration_min,intensity,possible_triggers,what_helped,uncertain,abc_observations(antecedent,behavior,consequence)", "occurred_at");
    const byType = tally(events, "behavior_type");
    add({ heading: "Behavior observations by type", note: "Possible triggers are the parent's observations, not confirmed causes.", chart: byType.length ? { data: byType.map(([k, v]) => ({ type: humanize(k), count: v })), xKey: "type", bars: [{ key: "count", label: "Events" }] } : undefined, empty: "No behavior events recorded in this period." });
    if (events.length) add({ heading: "ABC observations (Antecedent – Behavior – Consequence)", table: { head: ["When", "Type", "Before", "What happened", "After", "Helped", "Certainty"], rows: events.map((e) => {
      const abc = (Array.isArray(e.abc_observations) ? e.abc_observations[0] : e.abc_observations) as Row | undefined;
      return [formatDateTime(String(e.occurred_at)), humanize(String(e.behavior_type)), s(abc?.antecedent ?? e.possible_triggers), s(abc?.behavior), s(abc?.consequence), s(e.what_helped), e.uncertain ? "Uncertain" : "—"];
    }) } });
    const calming = await all("calming_strategies", "kind,title,effectiveness", "kind");
    if (calming.length) add({ heading: "Calming profile", table: { head: ["Type", "Strategy", "Effectiveness (parent rating)"], rows: calming.map((c) => [humanize(String(c.kind)), s(c.title), c.effectiveness ? `${c.effectiveness}/5` : "—"]) } });
  };

  const feedingSection = async () => {
    const meals = await inRange("feeding_observations", "meal_type,occurred_at,foods_offered,foods_accepted,foods_refused,independence,duration_min", "occurred_at");
    add({ heading: "Meals in this period", table: meals.length ? { head: ["When", "Meal", "Offered", "Accepted", "Refused", "Independence"], rows: meals.map((m) => [formatDateTime(String(m.occurred_at)), humanize(String(m.meal_type)), s(m.foods_offered), s(m.foods_accepted), s(m.foods_refused), humanize(s(m.independence))]) } : undefined, empty: "No meals recorded in this period." });
    const foods = await all("food_records", "food_name,preference,texture,notes", "food_name");
    if (foods.length) add({ heading: "Food preferences", table: { head: ["Food", "Preference", "Texture"], rows: foods.map((f) => [s(f.food_name), humanize(String(f.preference)), s(f.texture)]) } });
    const allergies = await supabase.from("child_medical_records").select("title,allergy_confirmation,severity").eq("child_id", child.id).eq("record_type", "allergy");
    const al = (allergies.data ?? []) as Row[];
    if (al.length) add({ heading: "Allergies", table: { head: ["Allergy", "Confirmation", "Severity"], rows: al.map((a) => [s(a.title), humanize(s(a.allergy_confirmation)), humanize(s(a.severity))]) } });
  };

  const sleepHealthSection = async () => {
    const sleep = await inRange("sleep_records", "sleep_type,start_at,end_at,night_wakings,quality", "start_at");
    const nights = sleep.filter((r) => r.sleep_type === "night" && r.end_at);
    const hours = (r: Row) => (Date.parse(String(r.end_at)) - Date.parse(String(r.start_at))) / 3600000;
    add({ heading: "Sleep overview", kv: [
      ["Nights logged", String(nights.length)],
      ["Average night sleep", nights.length ? `${(nights.reduce((a, r) => a + hours(r), 0) / nights.length).toFixed(1)} h` : "—"],
      ["Night wakings recorded", String(sleep.reduce((a, r) => a + (Number(r.night_wakings) || 0), 0))],
      ["Naps logged", String(sleep.filter((r) => r.sleep_type === "nap").length)],
    ], chart: nights.length ? { data: nights.map((n) => ({ date: formatDate(String(n.start_at), { month: "short", day: "numeric" }), hours: Number(hours(n).toFixed(1)) })), xKey: "date", bars: [{ key: "hours", label: "Night sleep (h)" }] } : undefined });
    const health = await inRange("health_records", "record_type,title,recorded_on,details,provider,source", "recorded_on", true);
    add({ heading: "Health records", table: health.length ? { head: ["Date", "Type", "Title", "Details", "Source"], rows: health.map((h) => [formatDate(String(h.recorded_on)), humanize(String(h.record_type)), s(h.title), s(h.details), SRC(h.source)]) } : undefined, empty: "No health records in this period." });
    const meds = await all("medication_records", "name,prescribed_by,instructions_as_prescribed,start_date,end_date", "start_date");
    if (meds.length) add({ heading: "Medications (as prescribed — copied from the prescription)", note: "LittleSteps does not calculate or recommend doses.", table: { head: ["Medication", "Prescribed by", "Instructions as written", "Dates"], rows: meds.map((m) => [s(m.name), s(m.prescribed_by), s(m.instructions_as_prescribed), `${m.start_date ? formatDate(String(m.start_date)) : "—"} – ${m.end_date ? formatDate(String(m.end_date)) : "ongoing"}`]) } });
  };

  const therapySection = async () => {
    const [profiles, sessions, acts] = await Promise.all([
      all("therapy_profiles", "therapy_type,therapist_name,credentials,goals,active", "therapy_type"),
      inRange("therapy_sessions", "session_date,goals_worked_on,summary,home_activities,source", "session_date", true),
      inRange("activity_completions", "completed_at,engagement,assistance_level,activity_library(title,category)", "completed_at"),
    ]);
    if (profiles.length) add({ heading: "Therapy team and goals", table: { head: ["Therapy", "Therapist", "Goals"], rows: profiles.filter((p) => p.active !== false).map((p) => [humanize(String(p.therapy_type)), `${s(p.therapist_name)}${p.credentials ? `, ${p.credentials}` : ""}`, s(p.goals)]) } });
    add({ heading: "Therapy sessions", table: sessions.length ? { head: ["Date", "Goals worked on", "Summary", "Home activities", "Source"], rows: sessions.map((t) => [formatDate(String(t.session_date)), s(t.goals_worked_on), s(t.summary), s(t.home_activities), SRC(t.source)]) } : undefined, empty: "No therapy sessions recorded in this period." });
    add({ heading: "Home activities completed", table: acts.length ? { head: ["Date", "Activity", "Engagement", "Assistance"], rows: acts.map((a) => [formatDate(String(a.completed_at)), s((a.activity_library as Row | null)?.title), a.engagement ? `${a.engagement}/5` : "—", humanize(s(a.assistance_level))]) } : undefined, empty: "No activities logged in this period." });
  };

  const dailyLivingSection = async () => {
    const recs = await inRange("daily_living_records", "skill,recorded_on,assistance_level,notes", "recorded_on", true);
    const levels = ["full", "partial", "minimal", "none"];
    const skills = [...new Set(recs.map((r) => String(r.skill)))];
    add({ heading: "Assistance needed by skill", note: "Counts of recorded attempts by the level of help given.",
      chart: recs.length ? { data: skills.map((sk) => Object.fromEntries([["skill", humanize(sk)], ...levels.map((l) => [l, recs.filter((r) => r.skill === sk && r.assistance_level === l).length])])), xKey: "skill", bars: levels.map((l) => ({ key: l, label: l === "none" ? "Independent" : `${humanize(l)} help` })) } : undefined,
      empty: "No daily living records in this period." });
    if (recs.length) add({ heading: "Records", table: { head: ["Date", "Skill", "Assistance", "Notes"], rows: recs.map((r) => [formatDate(String(r.recorded_on)), humanize(String(r.skill)), humanize(String(r.assistance_level)), s(r.notes)]) } });
  };

  // Profile header for every report
  add({ heading: "Child profile", kv: [
    ["Name", child.name], ["Age", ageFromBirthday(child.birthday).label], ["Date of birth", formatDate(child.birthday)],
    ...(child.reported_diagnosis ? [["Parent-reported diagnosis", child.reported_diagnosis] as [string, string]] : []),
    ...(child.communication_abilities ? [["Communication (parent description)", child.communication_abilities] as [string, string]] : []),
    ...(child.current_therapies ? [["Current therapies", child.current_therapies] as [string, string]] : []),
    ...(child.pediatrician_name ? [["Pediatrician", child.pediatrician_name] as [string, string]] : []),
  ] });

  switch (type) {
    case "milestones": await milestonesSection(); break;
    case "communication": await communicationSection(); break;
    case "behavior": await behaviorSection(); break;
    case "feeding": await feedingSection(); break;
    case "sleep_health": await sleepHealthSection(); break;
    case "therapy": await therapySection(); break;
    case "daily_living": await dailyLivingSection(); break;
    case "summary": {
      await milestonesSection(); await communicationSection(); await behaviorSection(); await sleepHealthSection(); await therapySection();
      const appts = await supabase.from("appointments").select("title,appointment_type,starts_at,provider").eq("child_id", child.id).gte("starts_at", new Date().toISOString()).order("starts_at").limit(10);
      const ap = (appts.data ?? []) as Row[];
      if (ap.length) add({ heading: "Upcoming appointments", table: { head: ["When", "Appointment", "Provider"], rows: ap.map((a) => [formatDateTime(String(a.starts_at)), s(a.title), s(a.provider)]) } });
      if (child.parent_notes) add({ heading: "Parent notes", kv: [["Notes", child.parent_notes]] });
      break;
    }
  }

  return {
    type, title: REPORT_TYPES.find((t) => t.value === type)!.label, child: child.name, age: ageFromBirthday(child.birthday).label,
    start, end, generatedAt: new Date().toISOString(), sections, isDemo: child.is_demo,
  };
}
