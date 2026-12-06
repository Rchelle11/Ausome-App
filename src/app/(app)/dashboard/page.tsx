import Link from "next/link";
import { CalendarClock, Plus, Bell } from "lucide-react";
import { getChildren, getSession, signedUrl } from "@/lib/session";
import { recentTimeline, regressionFlags, startOfToday } from "@/lib/data";
import { getDict } from "@/lib/i18n";
import { ageFromBirthday, formatDate, formatDateTime } from "@/lib/utils";
import { ModuleCard, StatCard } from "@/components/ui/server";
import { Alert, Badge, EmptyState } from "@/components/ui";
import { MarkReadButton } from "./MarkReadButton";
import { AffirmationCard } from "@/components/AffirmationCard";

export const metadata = { title: "Dashboard" };

/** The six things parents record most often. Everything else lives in the menu. */
const QUICK = [
  { href: "/tracker?add=journal", label: { en: "Add observation", fil: "Magtala ng obserbasyon" }, emoji: "📝", tone: "bg-lavender-soft" },
  { href: "/calmsteps?add=behavior", label: { en: "Record behavior", fil: "Itala ang kilos" }, emoji: "💜", tone: "bg-sky" },
  { href: "/feeding?add=meals", label: { en: "Record a meal", fil: "Itala ang kain" }, emoji: "🍽️", tone: "bg-pink" },
  { href: "/communication?add=communication", label: { en: "Communication", fil: "Komunikasyon" }, emoji: "🗣️", tone: "bg-sage" },
  { href: "/milestones?add=milestones", label: { en: "New skill / milestone", fil: "Bagong kasanayan" }, emoji: "🌟", tone: "bg-cream border border-[#f0e6d8]" },
  { href: "/tracker?add=photo", label: { en: "Add a photo", fil: "Magdagdag ng litrato" }, emoji: "📷", tone: "bg-lavender-soft" },
] as const;

function HardMoment({ title, hint }: { title: string; hint: string }) {
  return (
    <Link href="/help-now" className="flex items-center gap-4 rounded-[var(--radius-card)] bg-lavender p-5 text-white shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 hover:shadow-lg">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/20 text-3xl" aria-hidden>🧭</span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold leading-tight">{title}</span>
        <span className="mt-0.5 block text-sm opacity-90">{hint}</span>
      </span>
      <span className="text-2xl" aria-hidden>›</span>
    </Link>
  );
}

export default async function DashboardPage() {
  const { supabase, profile, appUser } = await getSession();
  const { active: child } = await getChildren();
  const d = getDict(profile.language);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? d.goodMorning : hour < 18 ? d.goodAfternoon : d.goodEvening;
  const name = profile.display_name?.split(" ")[0] || "there";

  if (!child) {
    return (
      <div>
        <h1 className="h1">{greeting}, {name} 👋</h1>
        <div className="mt-6"><HardMoment title={d.hardMomentTitle} hint={d.hardMomentHint} /></div>
        <div className="mt-6"><AffirmationCard lang={profile.language} startIndex={Math.floor(Date.now() / 86400000)} /></div>
        <div className="mt-6"><EmptyState icon="👶" title={d.noChild} hint="Everything in LittleSteps is organised around your child's individual profile." action={<Link href="/children/new" className="btn-primary"><Plus className="h-4 w-4" />{d.addChild}</Link>} /></div>
      </div>
    );
  }

  const today = startOfToday();
  const nowIso = new Date().toISOString();
  const count = (table: string, col: string) => supabase.from(table).select("id", { count: "exact", head: true }).eq("child_id", child.id).gte(col, today);
  const [meals, journal, behavior, emotions, sleepRes, achievements, appts, observations, notes, completions, timeline, regressions, photo] = await Promise.all([
    count("feeding_observations", "occurred_at"),
    count("daily_journals", "occurred_at"),
    count("behavior_events", "occurred_at"),
    count("emotion_records", "recorded_at"),
    supabase.from("sleep_records").select("start_at,end_at").eq("child_id", child.id).gte("start_at", new Date(Date.now() - 36 * 3600000).toISOString()),
    supabase.from("milestone_observations").select("id,status,observed_on,developmental_milestones(title,category)").eq("child_id", child.id).in("status", ["emerging", "with_support", "independent"]).order("created_at", { ascending: false }).limit(4),
    supabase.from("appointments").select("id,title,starts_at,provider,appointment_type").eq("child_id", child.id).gte("starts_at", nowIso).order("starts_at").limit(4),
    supabase.from("daily_journals").select("id,title,occurred_at,notes").eq("child_id", child.id).order("occurred_at", { ascending: false }).limit(3),
    supabase.from("notifications").select("id,title,body,due_at").is("read_at", null).or(`due_at.is.null,due_at.lte.${new Date(Date.now() + 2 * 86400000).toISOString()}`).order("due_at", { ascending: true }).limit(5),
    supabase.from("activity_completions").select("activity_id").eq("child_id", child.id).gte("completed_at", new Date(Date.now() - 14 * 86400000).toISOString()),
    recentTimeline(supabase, child.id, 10),
    regressionFlags(supabase, child.id),
    signedUrl(child.photo_path),
  ]);

  const sleepMinutes = (sleepRes.data ?? []).reduce((sum, r) => sum + (r.end_at ? (Date.parse(r.end_at) - Date.parse(r.start_at)) / 60000 : 0), 0);
  const done = new Set((completions.data ?? []).map((c) => c.activity_id));
  let actQuery = supabase.from("activity_library").select("id,title,library,category,duration_min,review_status").is("owner_id", null).eq("published", true).limit(30);
  if (appUser.subscription_tier === "free") actQuery = actQuery.eq("is_premium", false);
  const { data: acts } = await actQuery;
  const pool = (acts ?? []).filter((a) => !done.has(a.id));
  const dayIndex = Math.floor(Date.now() / 86400000);
  const recommended = pool.length ? [0, 1, 2].map((i) => pool[(dayIndex + i * 7) % pool.length]).filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i) : [];

  const upcomingSoon = (appts.data ?? []).filter((a) => Date.parse(a.starts_at) - Date.now() < 2 * 86400000);
  const age = ageFromBirthday(child.birthday);

  return (
    <div className="space-y-6">
      <section className="card flex flex-col gap-4 bg-gradient-to-br from-lavender-soft via-white to-pink/60 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={child.name} className="h-20 w-20 rounded-3xl object-cover shadow" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-pink text-3xl font-bold text-[#9a4566]">{child.name[0]}</div>
          )}
          <div>
            <p className="text-sm text-muted">{greeting}, {name} 👋</p>
            <h1 className="h1">{child.name}</h1>
            <p className="text-sm text-muted">{age.label} old {child.is_demo && <Badge tone="amber">Demo data</Badge>}</p>
          </div>
        </div>
        <Link href={`/children/${child.id}`} className="btn-soft sm:ml-auto">View profile</Link>
      </section>

      {regressions.length > 0 && (
        <Alert tone="warn" title="Possible change in skills noted">
          You recorded {regressions.length === 1 ? "a milestone" : `${regressions.length} milestones`} moving to an earlier status ({regressions.slice(0, 2).map((r) => r.title).join(", ")}). Loss of previously observed skills should be discussed with your pediatrician for professional assessment. This is not a diagnosis. <Link href="/development/learn/when-to-talk" className="link">When to talk to your pediatrician →</Link>
        </Alert>
      )}

      <HardMoment title={d.hardMomentTitle} hint={d.hardMomentHint} />

      <section aria-label={d.quickLog}>
        <h2 className="h2 mb-3">{d.quickLog}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK.map((q) => (
            <Link key={q.href} href={q.href} className={`flex min-h-20 flex-col justify-between rounded-2xl p-3.5 text-sm font-semibold transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] ${q.tone}`}>
              <span className="text-2xl" aria-hidden>{q.emoji}</span>{q.label[profile.language]}
            </Link>
          ))}
        </div>
      </section>

      <AffirmationCard lang={profile.language} startIndex={Math.floor(Date.now() / 86400000)} />

      <section aria-label={profile.language === "fil" ? "Gabay at suporta" : "Guides and support"} className="grid gap-3 sm:grid-cols-2">
        <ModuleCard href="/development" icon="🌱" tone="bg-sage" title={profile.language === "fil" ? "Pag-unawa sa development" : "Understanding development"}
          description={profile.language === "fil" ? "Alamin, magmasid at maghanda sa konsultasyon" : "Learn, note what you see, prepare for visits"} />
        <ModuleCard href="/specialists" icon="🩺" tone="bg-sky" title={profile.language === "fil" ? "Maghanap ng espesyalista" : "Find a specialist"}
          description={profile.language === "fil" ? "Mga beripikadong propesyonal at appointments" : "Verified professionals and appointments"} />
      </section>

      <section aria-label={d.todayOverview}>
        <h2 className="h2 mb-3">{d.todayOverview}</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <StatCard label="Meals logged" value={meals.count ?? 0} tone="bg-pink" />
          <StatCard label="Observations" value={journal.count ?? 0} tone="bg-lavender-soft" />
          <StatCard label="Behavior events" value={behavior.count ?? 0} tone="bg-sky" />
          <StatCard label="Emotions recorded" value={emotions.count ?? 0} tone="bg-sage" />
          <StatCard label="Sleep (last 36h)" value={sleepMinutes ? `${Math.floor(sleepMinutes / 60)}h ${Math.round(sleepMinutes % 60)}m` : "—"} tone="bg-cream border border-[#f0e6d8]" />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="h2 mb-3">{d.timeline}</h2>
            {timeline.length === 0 ? <p className="text-sm text-muted">Nothing recorded yet. Use a quick action above to start.</p> : (
              <ol className="relative space-y-4 border-l-2 border-lavender-soft pl-5">
                {timeline.map((t) => (
                  <li key={t.id} className="relative">
                    <span className="absolute -left-[31px] flex h-6 w-6 items-center justify-center rounded-full bg-white text-sm shadow" aria-hidden>{t.icon}</span>
                    <Link href={t.href} className="block hover:text-lavender-dark">
                      <p className="text-sm font-medium first-letter:uppercase">{t.title}</p>
                      <p className="text-xs text-muted">{t.kind} · {formatDateTime(t.at)} · {t.source === "clinician" ? "Clinician entry" : "Parent observation"}</p>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="card">
            <h2 className="h2 mb-3">{d.recentObservations}</h2>
            {(observations.data ?? []).length === 0 ? <p className="text-sm text-muted">No observations yet.</p> : (
              <ul className="space-y-3">{observations.data!.map((o) => (
                <li key={o.id} className="rounded-2xl bg-cream p-3"><p className="font-medium">{o.title}</p><p className="text-xs text-muted">{formatDateTime(o.occurred_at)}</p>{o.notes && <p className="mt-1 line-clamp-2 text-sm">{o.notes}</p>}</li>
              ))}</ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card">
            <h2 className="h2 mb-3 flex items-center gap-2"><Bell className="h-5 w-5 text-lavender" />{d.reminders}</h2>
            {(notes.data ?? []).length === 0 && upcomingSoon.length === 0 ? <p className="text-sm text-muted">No pending reminders.</p> : (
              <ul className="space-y-2">
                {upcomingSoon.map((a) => <li key={a.id} className="rounded-2xl bg-sky p-3 text-sm"><p className="font-medium">{a.title}</p><p className="text-xs text-muted">{formatDateTime(a.starts_at)}</p></li>)}
                {notes.data!.map((n) => (
                  <li key={n.id} className="flex items-start gap-2 rounded-2xl bg-lavender-soft p-3 text-sm">
                    <div className="flex-1"><p className="font-medium">{n.title}</p>{n.body && <p className="text-xs text-muted">{n.body}</p>}{n.due_at && <p className="text-xs text-muted">{formatDateTime(n.due_at)}</p>}</div>
                    <MarkReadButton id={n.id} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="h2 mb-3 flex items-center gap-2"><CalendarClock className="h-5 w-5 text-lavender" />{d.upcoming}</h2>
            {(appts.data ?? []).length === 0 ? <p className="text-sm text-muted">No upcoming appointments. <Link className="link" href="/therapy?add=appointments">Add one</Link> · <Link className="link" href="/specialists/appointments">Specialist appointments</Link></p> : (
              <ul className="space-y-2">{appts.data!.map((a) => (
                <li key={a.id} className="rounded-2xl bg-cream p-3 text-sm"><p className="font-medium">{a.title}</p><p className="text-xs text-muted">{formatDateTime(a.starts_at)}{a.provider ? ` · ${a.provider}` : ""}</p></li>
              ))}</ul>
            )}
          </section>

          <section className="card">
            <h2 className="h2 mb-3">{d.recentAchievements}</h2>
            {(achievements.data ?? []).length === 0 ? <p className="text-sm text-muted">Track milestones to celebrate progress here.</p> : (
              <ul className="space-y-2">{achievements.data!.map((a) => {
                const m = a.developmental_milestones as unknown as { title: string } | null;
                return <li key={a.id} className="flex items-start gap-2 text-sm"><span aria-hidden>🌟</span><div><p className="font-medium">{m?.title}</p><p className="text-xs text-muted">{a.status.replace(/_/g, " ")} · {formatDate(a.observed_on)}</p></div></li>;
              })}</ul>
            )}
          </section>

          <section className="card">
            <h2 className="h2 mb-1">{d.recommended}</h2>
            <p className="mb-3 text-xs text-muted">Ideas from the activity library. Follow your child&apos;s lead and interests.</p>
            {recommended.length === 0 ? <p className="text-sm text-muted">No activities available.</p> : (
              <ul className="space-y-2">{recommended.map((a) => (
                <li key={a.id}><Link href={`/learning?activity=${a.id}`} className="block rounded-2xl bg-sage/60 p-3 text-sm hover:bg-sage"><p className="font-medium">{a.title}</p><p className="text-xs text-muted">{a.library} · {a.category.replace(/_/g, " ")}{a.duration_min ? ` · ${a.duration_min} min` : ""}</p></Link></li>
              ))}</ul>
            )}
          </section>
        </aside>
      </div>
      <p className="text-center text-xs text-muted">{d.disclaimer}</p>
    </div>
  );
}
