import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, Plus, Bell, CheckCircle2, Circle, ChevronRight } from "lucide-react";
import { getChildren, getPlan, getSession, signedUrl } from "@/lib/session";
import { recentTimeline, regressionFlags, startOfToday } from "@/lib/data";
import { getDict } from "@/lib/i18n";
import { ageFromBirthday, formatDate, formatDateTime } from "@/lib/utils";
import { ModuleCard } from "@/components/ui/server";
import { Alert, Badge, EmptyState } from "@/components/ui";
import { MarkReadButton } from "./MarkReadButton";
import { AffirmationCard } from "@/components/AffirmationCard";
import { Floaties, Mascot } from "@/components/mascots/Mascot";

export const metadata = { title: "Dashboard" };

/** The four everyday actions, plus smaller shortcuts for the other quick logs. */
const QUICK = [
  { href: "/tracker?add=journal", label: { en: "Add Observation", fil: "Magtala ng obserbasyon" }, emoji: "📝", tone: "from-lavender-soft" },
  { href: "/milestones?add=milestones", label: { en: "Track Milestone", fil: "Itala ang milestone" }, emoji: "🌟", tone: "from-cream" },
  { href: "/tracker", label: { en: "Daily Journal", fil: "Talaarawan" }, emoji: "📔", tone: "from-pink" },
  { href: "/activities", label: { en: "Explore Activities", fil: "Mga aktibidad" }, emoji: "🧸", tone: "from-sage" },
] as const;
const MORE_LOGS = [
  { href: "/calmsteps?add=behavior", label: { en: "Record behavior", fil: "Itala ang kilos" }, emoji: "💜" },
  { href: "/feeding?add=meals", label: { en: "Record a meal", fil: "Itala ang kain" }, emoji: "🍽️" },
  { href: "/communication?add=communication", label: { en: "Communication", fil: "Komunikasyon" }, emoji: "🗣️" },
  { href: "/tracker?add=photo", label: { en: "Add a photo", fil: "Magdagdag ng litrato" }, emoji: "📷" },
] as const;
const STATUS_LABEL: Record<string, string> = { emerging: "Emerging", with_support: "With support", independent: "Independent" };

function HardMoment({ title, hint }: { title: string; hint: string }) {
  return (
    <Link href="/help-now" className="card-interactive group flex items-center gap-4 bg-gradient-to-r from-pink via-white to-lavender-soft p-4">
      <Mascot kind="cloud" mood="calm" size={64} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-extrabold leading-tight">{title}</span>
        <span className="mt-0.5 block text-sm text-muted">{hint}</span>
      </span>
      <ChevronRight aria-hidden className="h-6 w-6 shrink-0 text-lavender-dark transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export default async function DashboardPage() {
  const { supabase, profile, user } = await getSession();
  const { data: onboarding } = await supabase.from("parent_profiles").select("onboarding_completed").eq("user_id", user.id).maybeSingle();
  if (onboarding && !onboarding.onboarding_completed) redirect("/parent/onboarding");
  const { active: child } = await getChildren();
  const d = getDict(profile.language);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? d.goodMorning : hour < 18 ? d.goodAfternoon : d.goodEvening;
  const name = profile.display_name?.split(" ")[0] || "there";

  const fil = profile.language === "fil";
  const t = (en: string, f: string) => (fil ? f : en);

  const Hero = ({ children: extra }: { children?: React.ReactNode }) => (
    <section className="hero-purple ls-rise relative overflow-hidden rounded-[2rem] p-5 text-white shadow-[var(--shadow-lift)] sm:p-7">
      <Floaties className="-top-6 right-0 h-28 w-56 opacity-80 sm:h-32 sm:w-72" />
      <span aria-hidden className="pointer-events-none absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
      <div className="relative flex items-end gap-3">
        <div className="min-w-0 flex-1 pb-1">
          {extra}
          <p className="mt-4 text-sm font-semibold text-white/85">{greeting}</p>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{t(`Hello, ${name}!`, `Kumusta, ${name}!`)}</h1>
          <p className="mt-1 text-white/90">{t("Let's take little steps together.", "Sabay-sabay tayong humakbang nang paunti-unti.")}</p>
        </div>
        <div className="relative shrink-0">
          <span className="absolute -left-20 top-0 hidden rounded-2xl rounded-br-sm bg-white/95 px-3 py-1.5 text-xs font-bold text-lavender-dark shadow sm:block">{t("You're doing great!", "Ang galing mo!")}</span>
          <Mascot kind="bear" mood="wave" size={128} className="-mb-2 sm:mt-6" />
        </div>
      </div>
    </section>
  );

  if (!child) {
    return (
      <div className="space-y-6">
        <Hero />
        <HardMoment title={d.hardMomentTitle} hint={d.hardMomentHint} />
        <EmptyState icon="👶" mascot="bear" title={d.noChild} hint="Everything in LittleSteps is organised around your child's individual profile." action={<Link href="/children/new" className="btn-primary"><Plus className="h-4 w-4" />{d.addChild}</Link>} />
        <AffirmationCard lang={profile.language} startIndex={Math.floor(Date.now() / 86400000)} />
      </div>
    );
  }

  const today = startOfToday();
  const nowIso = new Date().toISOString();
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const count = (table: string, col: string, since = today) => supabase.from(table).select("id", { count: "exact", head: true }).eq("child_id", child.id).gte(col, since);
  const [meals, journal, behavior, emotions, commWeek, sleepRes, achievements, appts, observations, notes, completions, timeline, regressions, photo, milestoneRows] = await Promise.all([
    count("feeding_observations", "occurred_at"),
    count("daily_journals", "occurred_at"),
    count("behavior_events", "occurred_at"),
    count("emotion_records", "recorded_at"),
    count("communication_records", "observed_at", weekAgo),
    supabase.from("sleep_records").select("start_at,end_at").eq("child_id", child.id).gte("start_at", new Date(Date.now() - 36 * 3600000).toISOString()),
    supabase.from("milestone_observations").select("id,status,observed_on,developmental_milestones(title,category)").eq("child_id", child.id).in("status", ["emerging", "with_support", "independent"]).order("created_at", { ascending: false }).limit(4),
    supabase.from("appointments").select("id,title,starts_at,provider,appointment_type").eq("child_id", child.id).gte("starts_at", nowIso).order("starts_at").limit(4),
    supabase.from("daily_journals").select("id,title,occurred_at,notes").eq("child_id", child.id).order("occurred_at", { ascending: false }).limit(3),
    supabase.from("notifications").select("id,title,body,due_at").is("read_at", null).or(`due_at.is.null,due_at.lte.${new Date(Date.now() + 2 * 86400000).toISOString()}`).order("due_at", { ascending: true }).limit(5),
    supabase.from("activity_completions").select("activity_id,completed_at").eq("child_id", child.id).gte("completed_at", new Date(Date.now() - 14 * 86400000).toISOString()),
    recentTimeline(supabase, child.id, 10),
    regressionFlags(supabase, child.id),
    signedUrl(child.photo_path),
    supabase.from("developmental_milestones").select("status").eq("child_id", child.id),
  ]);

  const sleepMinutes = (sleepRes.data ?? []).reduce((sum, r) => sum + (r.end_at ? (Date.parse(r.end_at) - Date.parse(r.start_at)) / 60000 : 0), 0);
  // Today's Little Steps: a stable daily pick. Activities done earlier (last 14 days) rotate out;
  // ones done today stay so the parent sees their progress.
  const doneToday = new Set((completions.data ?? []).filter((c) => c.completed_at >= today).map((c) => c.activity_id));
  const doneBefore = new Set((completions.data ?? []).filter((c) => c.completed_at < today).map((c) => c.activity_id));
  let actQuery = supabase.from("activity_library").select("id,title,library,category,duration_min,review_status").is("owner_id", null).eq("published", true).order("title").limit(40);
  if (!(await getPlan()).plus) actQuery = actQuery.eq("is_premium", false);
  const { data: acts } = await actQuery;
  const pool = (acts ?? []).filter((a) => !doneBefore.has(a.id));
  const dayIndex = Math.floor(Date.now() / 86400000);
  const recommended = pool.length ? [0, 1, 2].map((i) => pool[(dayIndex + i * 7) % pool.length]).filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i) : [];
  const stepsDone = recommended.filter((a) => doneToday.has(a.id)).length;

  const upcomingSoon = (appts.data ?? []).filter((a) => Date.parse(a.starts_at) - Date.now() < 2 * 86400000);
  const age = ageFromBirthday(child.birthday);
  const ms = milestoneRows.data ?? [];
  const progressed = ms.filter((m) => m.status !== "not_yet").length;
  const entriesToday = (meals.count ?? 0) + (journal.count ?? 0) + (behavior.count ?? 0) + (emotions.count ?? 0);
  const latest = (achievements.data ?? [])[0];
  const latestTitle = (latest?.developmental_milestones as unknown as { title: string } | null)?.title;

  const progressCards = [
    { href: "/milestones", emoji: "🌱", tone: "from-lavender-soft", title: t("Development", "Development"),
      value: ms.length ? `${progressed}/${ms.length}` : "—", hint: ms.length ? t("skills seen at least emerging", "kasanayang nakita na") : t("Add skills to follow", "Magdagdag ng kasanayan"),
      bar: ms.length ? progressed / ms.length : 0 },
    { href: "/communication", emoji: "🗣️", tone: "from-sky", title: t("Speech & communication", "Pagsasalita"),
      value: String(commWeek.count ?? 0), hint: t("moments noted this week", "naitala ngayong linggo") },
    { href: "/tracker", emoji: "☀️", tone: "from-sage", title: t("Daily activities", "Araw-araw"),
      value: String(entriesToday), hint: sleepMinutes ? t(`entries today · ${Math.floor(sleepMinutes / 60)}h ${Math.round(sleepMinutes % 60)}m sleep`, `tala ngayon · ${Math.floor(sleepMinutes / 60)}h tulog`) : t("entries today", "tala ngayong araw") },
    { href: "/milestones", emoji: "🌟", tone: "from-pink", title: t("Recent milestone", "Bagong milestone"),
      value: latestTitle ?? "—", hint: latest ? `${STATUS_LABEL[latest.status] ?? latest.status} · ${formatDate(latest.observed_on)}` : t("Celebrate new skills here", "Ipagdiwang ang bagong kasanayan"), small: true },
  ];

  return (
    <div className="space-y-6">
      <Hero>
        <div className="flex items-center gap-2">
          <Link href={`/children/${child.id}`} className="relative flex min-w-0 items-center gap-2 rounded-full bg-white/25 p-1 pr-3 backdrop-blur-md transition hover:bg-white/30 active:scale-[0.98]">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-white/60" />
            ) : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-extrabold text-lavender-dark">{child.name[0]}</span>}
            <span className="min-w-0 truncate text-sm font-bold">{child.name} · {age.label}</span>
          </Link>
          {child.is_demo && <Badge tone="amber">Demo data</Badge>}
          <Link href="/notifications" aria-label={d.notifications} className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur transition hover:bg-white/30 active:scale-95"><Bell className="h-5 w-5" /></Link>
        </div>
      </Hero>

      {regressions.length > 0 && (
        <Alert tone="warn" title="Possible change in skills noted">
          You recorded {regressions.length === 1 ? "a milestone" : `${regressions.length} milestones`} moving to an earlier status ({regressions.slice(0, 2).map((r) => r.title).join(", ")}). Loss of previously observed skills should be discussed with your pediatrician for professional assessment. This is not a diagnosis. <Link href="/development/learn/when-to-talk" className="link">When to talk to your pediatrician →</Link>
        </Alert>
      )}

      <section aria-label={t("Progress", "Progreso")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {progressCards.map((c, i) => (
          <Link key={c.title} href={c.href} style={{ animationDelay: `${i * 50}ms` }} className={`card-interactive ls-rise flex flex-col gap-2 bg-gradient-to-br ${c.tone} to-white p-4`}>
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-2xl shadow-[var(--shadow-soft)]" aria-hidden>{c.emoji}</span>
            <span className="text-xs font-bold text-muted">{c.title}</span>
            <span className={c.small ? "line-clamp-2 text-base font-extrabold leading-tight" : "text-3xl font-extrabold leading-none"}>{c.value}</span>
            <span className="text-xs text-muted">{c.hint}</span>
            {c.bar !== undefined && <span className="mt-auto block h-2 overflow-hidden rounded-full bg-white"><span className="ls-grow block h-full rounded-full bg-gradient-to-r from-lavender-light to-lavender" style={{ width: `${Math.round(c.bar * 100)}%` }} /></span>}
          </Link>
        ))}
      </section>

      <section className="card relative overflow-hidden bg-gradient-to-br from-white via-white to-lavender-soft p-5" aria-labelledby="steps">
        <div className="flex items-start gap-4">
          <Mascot kind="bunny" mood={stepsDone > 0 && stepsDone === recommended.length ? "celebrate" : "happy"} size={92} className="hidden shrink-0 sm:block" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="steps" className="text-xl font-extrabold">{t("Today's Little Steps", "Maliliit na Hakbang Ngayon")}</h2>
              <span className="rounded-full bg-lavender-soft px-3 py-1 text-xs font-extrabold text-lavender-dark">{stepsDone}/{recommended.length} {t("done", "tapos")}</span>
            </div>
            <p className="text-sm text-muted">{t("Gentle activity ideas for today. Follow your child's lead.", "Mga magaang aktibidad ngayong araw. Sundan ang hilig ng anak mo.")}</p>
            <div className="mt-3 flex gap-1.5" aria-hidden>
              {recommended.map((a) => <span key={a.id} className={`h-2.5 flex-1 rounded-full transition-colors duration-500 ${doneToday.has(a.id) ? "bg-gradient-to-r from-lavender-light to-lavender" : "bg-lavender-soft"}`} />)}
            </div>
            {recommended.length === 0 ? <p className="mt-3 text-sm text-muted">{t("No activities available yet.", "Wala pang aktibidad.")}</p> : (
              <ul className="mt-3 space-y-2">
                {recommended.map((a) => {
                  const done = doneToday.has(a.id);
                  return (
                    <li key={a.id}>
                      <Link href={`/${a.library === "sensory" ? "sensory" : "learning"}?activity=${a.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[var(--shadow-soft)] transition hover:-translate-y-0.5 active:scale-[0.99]">
                        {done ? <CheckCircle2 className="h-6 w-6 shrink-0 text-[#3f9a66]" aria-label={t("Done today", "Tapos na ngayon")} /> : <Circle className="h-6 w-6 shrink-0 text-[#cfc6f3]" aria-hidden />}
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate font-bold ${done ? "text-muted line-through decoration-lavender/50" : ""}`}>{a.title}</span>
                          <span className="block text-xs capitalize text-muted">{a.library} · {a.category.replace(/_/g, " ")}{a.duration_min ? ` · ${a.duration_min} min` : ""}</span>
                        </span>
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section aria-label={d.quickLog}>
        <h2 className="h2 mb-3">{d.quickLog}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {QUICK.map((q) => (
            <Link key={q.href} href={q.href} className={`card-interactive flex min-h-24 flex-col justify-between gap-2 bg-gradient-to-br ${q.tone} to-white p-4 text-sm font-extrabold`}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-2xl shadow-[var(--shadow-soft)]" aria-hidden>{q.emoji}</span>{q.label[profile.language]}
            </Link>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {MORE_LOGS.map((q) => <Link key={q.href} href={q.href} className="chip min-h-10 px-3.5 text-sm font-semibold"><span aria-hidden>{q.emoji}</span>{q.label[profile.language]}</Link>)}
        </div>
      </section>

      <HardMoment title={d.hardMomentTitle} hint={d.hardMomentHint} />

      <AffirmationCard lang={profile.language} startIndex={Math.floor(Date.now() / 86400000)} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="h2 mb-3">{d.timeline}</h2>
            {timeline.length === 0 ? <p className="text-sm text-muted">Nothing recorded yet. Use a quick action above to start.</p> : (
              <ol className="relative space-y-4 border-l-2 border-dashed border-lavender-light/50 pl-5">
                {timeline.map((tl) => (
                  <li key={tl.id} className="relative">
                    <span className="absolute -left-[33px] flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm shadow-[var(--shadow-soft)]" aria-hidden>{tl.icon}</span>
                    <Link href={tl.href} className="block rounded-2xl px-2 py-1 transition hover:bg-lavender-soft/60">
                      <p className="text-sm font-bold first-letter:uppercase">{tl.title}</p>
                      <p className="text-xs text-muted">{tl.kind} · {formatDateTime(tl.at)} · {tl.source === "clinician" ? "Clinician entry" : "Parent observation"}</p>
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
                <li key={o.id} className="rounded-2xl bg-gradient-to-r from-cream to-white p-3"><p className="font-bold">{o.title}</p><p className="text-xs text-muted">{formatDateTime(o.occurred_at)}</p>{o.notes && <p className="mt-1 line-clamp-2 text-sm">{o.notes}</p>}</li>
              ))}</ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card">
            <h2 className="h2 mb-3 flex items-center gap-2"><Bell className="h-5 w-5 text-lavender" />{d.reminders}</h2>
            {(notes.data ?? []).length === 0 && upcomingSoon.length === 0 ? <p className="text-sm text-muted">No pending reminders.</p> : (
              <ul className="space-y-2">
                {upcomingSoon.map((a) => <li key={a.id} className="rounded-2xl bg-sky p-3 text-sm"><p className="font-bold">{a.title}</p><p className="text-xs text-muted">{formatDateTime(a.starts_at)}</p></li>)}
                {notes.data!.map((n) => (
                  <li key={n.id} className="flex items-start gap-2 rounded-2xl bg-lavender-soft p-3 text-sm">
                    <div className="flex-1"><p className="font-bold">{n.title}</p>{n.body && <p className="text-xs text-muted">{n.body}</p>}{n.due_at && <p className="text-xs text-muted">{formatDateTime(n.due_at)}</p>}</div>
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
                <li key={a.id} className="rounded-2xl bg-cream p-3 text-sm"><p className="font-bold">{a.title}</p><p className="text-xs text-muted">{formatDateTime(a.starts_at)}{a.provider ? ` · ${a.provider}` : ""}</p></li>
              ))}</ul>
            )}
          </section>

          <section className="grid gap-3">
            <ModuleCard href="/development" icon="🌱" tone="bg-sage" title={fil ? "Pag-unawa sa development" : "Understanding development"}
              description={fil ? "Alamin, magmasid at maghanda sa konsultasyon" : "Learn, note what you see, prepare for visits"} />
            <ModuleCard href="/specialists" icon="🩺" tone="bg-sky" title={fil ? "Maghanap ng espesyalista" : "Find a specialist"}
              description={fil ? "Mga beripikadong propesyonal at appointments" : "Verified professionals and appointments"} />
          </section>
        </aside>
      </div>
      <p className="text-center text-xs text-muted">{d.disclaimer}</p>
    </div>
  );
}
