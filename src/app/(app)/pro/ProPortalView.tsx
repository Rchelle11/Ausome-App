import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getCategories, photoUrls } from "@/lib/specialists/data";
import { CONCERNS, CREDENTIAL_TYPES, feeRange, recordLabel, regionName, REQUEST_STATUS, SERVICES, VERIFY_STATUS, WEEKDAYS } from "@/lib/specialists/text";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Alert, Badge, EmptyState, Help } from "@/components/ui";
import { cn } from "@/lib/utils";
import { Avatar } from "../specialists/_ui";
import { Mascot } from "@/components/mascots/Mascot";
import {
  ClinicActions, CredentialItemActions, DeleteHours, DeleteService, HoursForm, ListingForm, NewClinic, NewCredential, OpenReferral,
  PhotoUpload, RespondForm, ServiceForm, SubmitListingButton, type ClinicRow, type CredentialRow, type ListingValues,
} from "./ProClient";
import { BlockedDatesEditor, BookingSettingsForm, BreaksEditor, type BookingSettings } from "./ScheduleClient";
import { BookingCard, type BookingRow } from "@/components/booking/BookingCard";

export const SECTIONS = ["dashboard", "appointments", "schedule", "profile", "credentials", "practice", "shared"] as const;
export type Section = (typeof SECTIONS)[number];
/** Sections that open once the profile is approved (verified). */
const NEEDS_APPROVAL: Section[] = ["appointments", "schedule", "shared"];

/** The professional portal. Each section is its own page under /professional. */
export async function ProPortalView({ section }: { section: Section }) {
  const { supabase, profile, user } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const categories = await getCategories();
  const { data: sp } = await supabase.from("specialists").select("*").eq("user_id", user.id).maybeSingle();
  const tab = section;
  const catOptions = categories.map((c) => ({ id: c.id, label: `${c.emoji} ${fil ? c.name_fil : c.name_en}` }));
  const titles: Record<Section, string> = {
    dashboard: t("Overview", "Buod"), appointments: t("Appointments", "Mga appointment"), schedule: t("Schedule", "Schedule"), profile: t("Professional profile", "Professional profile"),
    credentials: t("Credentials", "Mga credential"), practice: t("Clinics & services", "Clinic at serbisyo"), shared: t("Shared records", "Shared records"),
  };

  if (!sp) redirect("/pro/register");

  const [{ data: creds }, { data: clinics }, { data: services }, { data: hours }, { data: requests }, { data: shares }, { data: log }, urls, { data: bset }, { data: breaks }, { data: blocked }, { data: bookingData }] = await Promise.all([
    supabase.from("specialist_credentials").select("id,credential_type,title,issuing_body,credential_number,issued_on,expires_on,document_path,is_primary,status,review_notes").eq("specialist_id", sp.id).order("is_primary", { ascending: false }),
    supabase.from("specialist_clinics").select("id,name,kind,role,phone,email,website,schedule_notes,verified_at,position,locations:clinic_locations(address_line,barangay,city,province,region,postal_code,latitude,longitude,maps_url,is_primary)").eq("specialist_id", sp.id).order("position"),
    supabase.from("specialist_services").select("id,service,description,mode,duration_min,fee_min,fee_max,fee_verified_at").eq("specialist_id", sp.id).order("created_at"),
    supabase.from("specialist_availability").select("id,clinic_id,weekday,start_time,end_time,mode,notes,verified_at").eq("specialist_id", sp.id).order("weekday").order("start_time"),
    supabase.from("appointment_requests").select("id,status,child_label,child_age_months,concerns,reason,preferred_mode,preferred_times,contact_method,contact_value,created_at,confirmed_starts_at,professional_message,referral:uploaded_documents(id,file_name)").eq("specialist_id", sp.id).eq("channel", "in_app").order("created_at", { ascending: false }).limit(100),
    supabase.from("child_record_shares").select("id,child_label,records_from,expires_at,status,last_accessed_at,message,created_at,perms:shared_record_permissions(record_type)").eq("specialist_id", sp.id).order("created_at", { ascending: false }),
    supabase.from("specialist_verifications").select("id,kind,status,notes,created_at").eq("specialist_id", sp.id).order("created_at", { ascending: false }).limit(20),
    photoUrls([sp.photo_path]),
    supabase.from("specialist_booking_settings").select("*").eq("specialist_id", sp.id).maybeSingle(),
    supabase.from("specialist_breaks").select("id,weekday,start_time,end_time,label").eq("specialist_id", sp.id).order("weekday", { nullsFirst: true }).order("start_time"),
    supabase.from("specialist_blocked_dates").select("id,blocked_on,reason").eq("specialist_id", sp.id).gte("blocked_on", new Date(Date.now() - 86400000).toISOString().slice(0, 10)).order("blocked_on"),
    supabase.from("appointment_bookings").select("id,status,mode,starts_at,ends_at,service,child_label,child_age_months,concerns,reason,proposed_starts_at,professional_message,parent_message,fee_quoted,specialist_id,parent_id,clinic:specialist_clinics(name),referral:uploaded_documents(file_name)")
      .eq("specialist_id", sp.id).gte("starts_at", new Date(Date.now() - 30 * 86400000).toISOString()).order("starts_at").limit(200),
  ]);
  const bookingRows: BookingRow[] = (bookingData ?? []).map((b) => ({
    ...b, clinic_name: (b.clinic as unknown as { name: string } | null)?.name ?? null, referral_name: (b.referral as unknown as { file_name: string } | null)?.file_name ?? null,
  })) as unknown as BookingRow[];
  const needsReply = bookingRows.filter((b) => ["pending", "reschedule_requested"].includes(b.status));
  const upcomingBookings = bookingRows.filter((b) => b.status === "confirmed" && Date.parse(b.starts_at) >= Date.now() - 3600000);
  const toClose = bookingRows.filter((b) => b.status === "confirmed" && Date.parse(b.starts_at) < Date.now() - 3600000);
  const otherBookings = bookingRows.filter((b) => !needsReply.includes(b) && !upcomingBookings.includes(b) && !toClose.includes(b));
  const cat = categories.find((c) => c.id === sp.category_id);
  const credList = (creds ?? []) as CredentialRow[];
  const clinicRows: ClinicRow[] = (clinics ?? []).map((c) => {
    const locs = (c.locations ?? []) as unknown as (NonNullable<ClinicRow["loc"]> & { is_primary: boolean })[];
    const loc = locs.find((l) => l.is_primary) ?? locs[0] ?? null;
    return { id: c.id, name: c.name, kind: c.kind, role: c.role, phone: c.phone, email: c.email, website: c.website, schedule_notes: c.schedule_notes, verified_at: c.verified_at, loc };
  });
  const st = VERIFY_STATUS[sp.status];
  const hasPrimary = credList.some((c) => c.is_primary);
  const canSubmit = ["draft", "rejected", "expired", "under_review", "needs_info"].includes(sp.status) && hasPrimary;
  const openRequests = (requests ?? []).filter((r) => ["sent", "seen"].includes(r.status));
  const now = Date.now();
  const [{ count: totalAppointments }, { data: convos }, { data: parts }, { data: unreadRows }] = await Promise.all([
    supabase.from("appointment_bookings").select("id", { count: "exact", head: true }).eq("specialist_id", sp.id).in("status", ["confirmed", "completed"]),
    supabase.from("conversations").select("id,last_message_at,last_message_preview").eq("specialist_id", sp.id).order("last_message_at", { ascending: false, nullsFirst: false }).limit(4),
    supabase.from("conversation_participants").select("conversation_id,user_id,display_name").neq("user_id", user.id).limit(50),
    supabase.rpc("my_unread_messages"),
  ]);
  const unreadSet = new Set(((unreadRows ?? []) as { conversation_id: string; unread: number }[]).filter((u) => u.unread > 0).map((u) => u.conversation_id));
  const unreadConversations = unreadSet.size;
  const recentConvos = (convos ?? []).map((c) => ({
    id: c.id, preview: c.last_message_preview as string | null, unread: unreadSet.has(c.id),
    name: (parts ?? []).find((p) => p.conversation_id === c.id)?.display_name ?? t("Parent", "Magulang"),
  }));
  const locked = NEEDS_APPROVAL.includes(section) && sp.status !== "verified";
  const initial: ListingValues = {
    category_id: sp.category_id, full_name: sp.full_name, credentials_suffix: sp.credentials_suffix, professional_title: sp.professional_title, bio: sp.bio, scope_of_practice: sp.scope_of_practice,
    training: sp.training, years_experience: sp.years_experience ?? null, autism_experience: sp.autism_experience, focus_areas: sp.focus_areas, languages: sp.languages, offers_in_person: sp.offers_in_person,
    offers_online: sp.offers_online, contact_phone: sp.contact_phone, contact_email: sp.contact_email, website: sp.website, booking_method: sp.booking_method,
    booking_url: sp.booking_url, booking_notes: sp.booking_notes, fee_min: sp.fee_min, fee_max: sp.fee_max, fee_notes: sp.fee_notes,
    payment_options: sp.payment_options, accepts_app_requests: sp.accepts_app_requests, accepts_record_sharing: sp.accepts_record_sharing,
  };

  return (
    <div className="mx-auto max-w-5xl">
      {section === "dashboard" ? (
        <header className="relative mb-5 overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#e5f1ff] via-white to-[#f1edff] p-5 shadow-[var(--shadow-soft)] sm:p-7">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar url={sp.photo_path ? urls[sp.photo_path] ?? null : null} name={sp.full_name} size="h-16 w-16" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-muted">{t("Welcome back", "Maligayang pagbabalik")}{greetingTime(lang)}</p>
              <h1 className="text-2xl font-extrabold sm:text-3xl">{sp.full_name}</h1>
              <p className="text-sm text-muted">{cat?.emoji} {fil ? cat?.name_fil : cat?.name_en}</p>
            </div>
            <Mascot kind="elephant" mood={sp.status === "verified" ? "celebrate" : "think"} size={88} className="hidden sm:block" />
          </div>
          <VerificationBanner lang={lang} status={sp.status} />
        </header>
      ) : (
        <header className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] bg-white/80 p-4 shadow-[var(--shadow-soft)]">
          <Avatar url={sp.photo_path ? urls[sp.photo_path] ?? null : null} name={sp.full_name} size="h-12 w-12" />
          <div className="min-w-0 flex-1"><p className="truncate font-bold">{sp.full_name}</p><p className="text-xs text-muted">{cat?.emoji} {fil ? cat?.name_fil : cat?.name_en}</p></div>
          <Badge tone={st?.tone ?? "gray"}>{st?.label[lang] ?? sp.status}</Badge>
        </header>
      )}
      {section !== "dashboard" && <h2 className="h1 mb-4">{titles[section]}</h2>}
      {locked ? <LockedSection lang={lang} status={sp.status} /> : <>

      {tab === "dashboard" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([
              [upcomingBookings.length, t("Upcoming appointments", "Paparating na appointment"), "/professional/appointments", "🗓️", "bg-sky"],
              [needsReply.length + openRequests.length, t("Pending requests", "Naghihintay na request"), "/professional/appointments", "📬", "bg-pink"],
              [totalAppointments ?? 0, t("Total appointments", "Kabuuang appointment"), "/professional/appointments", "✅", "bg-sage"],
              [unreadConversations, t("Unread conversations", "Hindi pa nababasang usapan"), "/messages", "💬", "bg-lavender-soft"],
            ] as const).map(([n, label, href, icon, tone]) => (
              <Link key={label} href={href} className="card-interactive p-4">
                <span className={cn("mb-2 flex h-10 w-10 items-center justify-center rounded-2xl text-lg", tone)} aria-hidden>{icon}</span>
                <p className="text-2xl font-extrabold">{n}</p><p className="text-sm text-muted">{label}</p>
              </Link>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card">
              <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h2">{t("Upcoming appointments", "Paparating na appointment")}</h2>
                {sp.status === "verified" && <Link href="/professional/appointments" className="link text-sm">{t("All", "Lahat")} →</Link>}</div>
              {sp.status !== "verified" ? <p className="text-sm text-muted">{t("Appointments open once your profile is approved.", "Bubukas ang appointments kapag na-approve na ang profile mo.")}</p>
                : upcomingBookings.length ? (
                  <ul className="divide-y divide-line">{upcomingBookings.slice(0, 4).map((b) => (
                    <li key={b.id} className="flex items-center gap-3 py-2.5">
                      <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl bg-sky text-[10px] font-bold uppercase leading-none text-[#2f5f9a]">
                        {new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short" }).format(new Date(b.starts_at))}
                        <span className="text-base">{new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", day: "numeric" }).format(new Date(b.starts_at))}</span></span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{b.child_label}</span>
                        <span className="block text-xs text-muted">{formatDateTime(b.starts_at)} · {b.mode === "online" ? "Online" : b.clinic_name ?? t("In person", "Personal")}</span></span>
                    </li>))}</ul>
                ) : <p className="text-sm text-muted">{t("No upcoming appointments.", "Walang paparating na appointment.")}</p>}
            </section>
            <section className="card">
              <div className="mb-3 flex items-center justify-between gap-2"><h2 className="h2">{t("Recent messages", "Mga bagong mensahe")}</h2><Link href="/messages" className="link text-sm">{t("Inbox", "Inbox")} →</Link></div>
              {recentConvos.length ? (
                <ul className="divide-y divide-line">{recentConvos.map((c) => (
                  <li key={c.id}><Link href={`/messages/${c.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#cbbdf6] to-[#a99aef] font-bold text-white" aria-hidden>{c.name.charAt(0).toUpperCase()}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block truncate text-xs text-muted">{c.preview ?? t("No messages yet", "Wala pang mensahe")}</span></span>
                    {c.unread && <span className="h-2.5 w-2.5 rounded-full bg-[#e0567f]" aria-label={t("Unread", "Hindi pa nababasa")} />}
                  </Link></li>))}</ul>
              ) : <p className="text-sm text-muted">{t("Conversations with parents appear here.", "Lalabas dito ang mga usapan ninyo ng magulang.")}</p>}
            </section>
          </div>
          {["draft", "needs_info", "rejected"].includes(sp.status) && (
            <Link href="/pro/register" className="card-interactive flex items-center justify-between gap-3 bg-lavender-soft/60 p-4">
              <span><span className="block font-semibold">{t("Continue your registration", "Ituloy ang registration")}</span>
                <span className="text-sm text-muted">{t("Step", "Hakbang")} {sp.registration_step} / 5</span></span>
              <span aria-hidden>→</span>
            </Link>
          )}
          {sp.status_note && <Alert tone={sp.status === "verified" ? "success" : "warn"} title={t("Note from the verification team", "Tala mula sa verification team")}>{sp.status_note}</Alert>}
          <div className="card">
            <h2 className="h2 mb-3">{t("Verification checklist", "Checklist ng verification")}</h2>
            <ul className="space-y-2 text-sm">
              {[
                [!!sp.full_name && !!sp.category_id, t("Profile with profession", "Profile at propesyon"), "profile"],
                [hasPrimary, t("Primary licence added (with a document)", "Naidagdag ang pangunahing licence (may dokumento)"), "credentials"],
                [clinicRows.length > 0 || sp.offers_online, t("Clinic address or online practice", "Address ng clinic o online na praktis"), "practice"],
                [sp.status !== "draft", t("Submitted for verification", "Naipasa para sa verification"), null],
                [sp.status === "verified", t("Verified and visible to parents", "Beripikado at nakikita ng magulang"), null],
              ].map(([ok, label, link]) => (
                <li key={String(label)} className="flex items-center gap-2"><span aria-hidden className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs", ok ? "bg-sage text-green-800" : "bg-lavender-soft text-muted")}>{ok ? "✓" : "•"}</span>
                  {link && !ok ? <Link className="link" href={`/professional/${link}`}>{String(label)}</Link> : <span>{String(label)}</span>}</li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              {canSubmit && <SubmitListingButton lang={lang} specialistId={sp.id} ready={canSubmit} />}
              <Link href={`/specialists/${sp.id}`} className="btn-ghost">{t("Preview listing", "Tingnan ang listing")}</Link>
            </div>
            {sp.status === "pending" && <p className="mt-2 text-sm text-muted">{t("Our team will check your licence with the issuing body and may contact your clinic.", "Susuriin ng team namin ang licence mo at maaaring kontakin ang clinic mo.")}</p>}
          </div>
          {(log ?? []).length > 0 && (
            <div className="card"><h2 className="h2 mb-2">{t("Verification history", "Kasaysayan ng verification")}</h2>
              <ul className="divide-y divide-line text-sm">{(log ?? []).map((l) => <li key={l.id} className="py-2"><span className="font-medium">{l.kind}</span> · {l.status}<span className="block text-xs text-muted">{formatDateTime(l.created_at)}{l.notes ? ` — ${l.notes}` : ""}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}

      {tab === "appointments" && (
        <div className="space-y-6">
          {!bset?.enabled && <Alert tone="info">{t("Online booking is off. Turn it on in the Schedule tab.", "Naka-off ang online booking. I-on sa Schedule tab.")} <Link className="link" href="/professional/schedule">{t("Open schedule", "Buksan ang schedule")}</Link></Alert>}
          {([
            [t("Needs your reply", "Kailangan ng sagot mo"), needsReply],
            [t("Upcoming", "Paparating"), upcomingBookings],
            [t("Mark as completed or no show", "Markahang tapos o hindi dumating"), toClose],
            [t("Other", "Iba pa"), otherBookings],
          ] as const).map(([title, list]) => list.length > 0 && (
            <section key={title}>
              <h2 className="h2 mb-3">{title} ({list.length})</h2>
              <div className="grid gap-3 lg:grid-cols-2">{list.map((b) => <BookingCard key={b.id} lang={lang} row={b} role="professional" />)}</div>
            </section>
          ))}
          {bookingRows.length === 0 && <EmptyState icon="🗓️" title={t("No bookings yet", "Wala pang booking")} hint={t("When parents book a free time, it appears here for you to confirm.", "Lalabas dito ang mga booking ng magulang para kumpirmahin mo.")} />}
        </div>
      )}

      {tab === "schedule" && (
        <div className="space-y-4">
          <section className="card"><h2 className="h2 mb-3">{t("Online booking", "Online booking")}</h2>
            <BookingSettingsForm lang={lang} initial={(bset ?? null) as BookingSettings | null} hasHours={(hours ?? []).length > 0} /></section>
          <section className="card">
            <h2 className="h2 mb-1">{t("Weekly hours", "Lingguhang oras")}</h2>
            <p className="mb-3 text-xs text-muted">{t("Parents can book only inside these hours.", "Sa loob lang ng mga oras na ito puwedeng mag-book.")}</p>
            {(hours ?? []).length > 0 && <ul className="mb-4 divide-y divide-line text-sm">{(hours ?? []).map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium">{WEEKDAYS[h.weekday][lang]}</span> {h.start_time.slice(0, 5)}–{h.end_time.slice(0, 5)} · {h.mode === "online" ? "Online" : clinicRows.find((c) => c.id === h.clinic_id)?.name ?? t("In person", "Personal")}</span><DeleteHours lang={lang} id={h.id} /></li>))}</ul>}
            <HoursForm lang={lang} specialistId={sp.id} clinics={clinicRows.map((c) => ({ id: c.id, name: c.name }))} />
          </section>
          <section className="card"><h2 className="h2 mb-3">{t("Breaks", "Mga pahinga")}</h2><BreaksEditor lang={lang} rows={breaks ?? []} /></section>
          <section className="card"><h2 className="h2 mb-3">{t("Days off", "Mga araw na walang clinic")}</h2><BlockedDatesEditor lang={lang} rows={blocked ?? []} /></section>
        </div>
      )}

      {tab === "profile" && (
        <div className="space-y-4">
          <div className="card"><h2 className="h2 mb-2">{t("Photo", "Litrato")}</h2><p className="mb-2 text-xs text-muted">{t("A clear, professional headshot. Shown only to signed-in parents.", "Malinaw at propesyonal na litrato. Para lang sa naka-sign in na magulang.")}</p><PhotoUpload lang={lang} specialistId={sp.id} hasPhoto={!!sp.photo_path} /></div>
          <div className="card"><ListingForm lang={lang} categories={catOptions} initial={initial} verified={sp.status === "verified"} /></div>
          <p className="text-xs text-muted">{t("Fees", "Bayad")}: {sp.fees_verified_at ? `${feeRange(sp.fee_min, sp.fee_max)} — ${t("verified", "beripikado")} ${formatDate(sp.fees_verified_at)}` : t("not yet verified (hidden from parents)", "hindi pa beripikado (nakatago sa magulang)")}</p>
        </div>
      )}

      {tab === "credentials" && (
        <div className="space-y-4">
          <Help title={t("What we check", "Ano ang sinusuri namin")}>
            <p>{t("We verify your PRC licence (or equivalent) with the issuing body, then any specialty certification or autism-related training you add. A verified licence does not automatically mean verified autism specialisation; each is shown separately to parents. Licence numbers are partly masked in public.", "Sinusuri namin ang PRC licence mo sa nag-isyu, pati ang specialty certification o autism training. Hiwalay na ipinapakita ang bawat isa. Bahagyang nakatago ang numero ng licence.")}</p>
          </Help>
          <NewCredential lang={lang} specialistId={sp.id} />
          {credList.length ? credList.map((c) => {
            const cs = VERIFY_STATUS[c.status];
            const expSoon = c.expires_on && Date.parse(c.expires_on) - now < 60 * 86400000;
            return (
              <div key={c.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><p className="font-semibold">{c.title} {c.is_primary && <Badge tone="lavender">{t("Primary", "Pangunahin")}</Badge>}</p>
                    <p className="text-sm text-muted">{CREDENTIAL_TYPES[c.credential_type]?.[lang]} · {c.issuing_body}{c.credential_number ? ` · ${c.credential_number}` : ""}</p>
                    <p className="text-xs text-muted">{c.expires_on ? `${t("Valid until", "Valid hanggang")} ${formatDate(c.expires_on)}` : t("No expiry date", "Walang expiry")}</p></div>
                  <Badge tone={cs?.tone ?? "gray"}>{cs?.label[lang] ?? c.status}</Badge>
                </div>
                {expSoon && c.status === "verified" && <p className="mt-2 rounded-xl bg-amber-50 p-2 text-sm text-amber-900">{t("Expiring soon — add your renewed licence to stay listed.", "Malapit nang mag-expire — idagdag ang na-renew na licence para manatiling nakalista.")}</p>}
                {c.review_notes && <p className="mt-2 text-sm"><span className="font-medium">{t("Reviewer note", "Tala ng reviewer")}: </span>{c.review_notes}</p>}
                {!c.document_path && <p className="mt-2 text-xs text-amber-800">{t("No document attached — verification is faster with one.", "Walang dokumento — mas mabilis ang verification kung mayroon.")}</p>}
                <div className="mt-3"><CredentialItemActions lang={lang} row={c} specialistId={sp.id} /></div>
              </div>
            );
          }) : <EmptyState icon="🪪" title={t("No credentials yet", "Wala pang credential")} hint={t("Add your PRC licence and mark it as primary.", "Idagdag ang PRC licence at markahan itong pangunahin.")} />}
        </div>
      )}

      {tab === "practice" && (
        <div className="space-y-4">
          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="h2">{t("Clinics", "Mga clinic")}</h2><NewClinic lang={lang} specialistId={sp.id} /></div>
            {clinicRows.length ? <ul className="space-y-3">{clinicRows.map((c) => (
              <li key={c.id} className="rounded-2xl border border-line p-3">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-medium">{c.name}</p>{c.loc && <p className="text-sm text-muted">{[c.loc.address_line, c.loc.city, regionName(c.loc.region)].filter(Boolean).join(", ")}</p>}</div>
                  <Badge tone={c.verified_at ? "sage" : "gray"}>{c.verified_at ? t("Checked", "Nasuri") : t("Not checked yet", "Hindi pa nasusuri")}</Badge></div>
                <div className="mt-2"><ClinicActions lang={lang} row={c} specialistId={sp.id} /></div>
              </li>))}</ul> : <p className="text-sm text-muted">{t("Add at least one clinic so parents near you can find you.", "Magdagdag ng kahit isang clinic para mahanap ka ng kalapit na magulang.")}</p>}
          </section>
          <section className="card">
            <h2 className="h2 mb-1">{t("Services", "Mga serbisyo")}</h2>
            <p className="mb-3 text-xs text-muted">{t("Only services within your profession's scope can be listed. Autism and developmental assessment are limited to professions that diagnose or assess.", "Mga serbisyo lang na saklaw ng propesyon mo ang puwedeng ilista.")}</p>
            {(services ?? []).length > 0 && <ul className="mb-4 divide-y divide-line text-sm">{(services ?? []).map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium">{SERVICES[v.service]?.[lang]}</span>{(v.fee_min != null || v.fee_max != null) && <span className="text-muted"> · {feeRange(v.fee_min, v.fee_max)} {v.fee_verified_at ? "✓" : t("(not verified)", "(hindi beripikado)")}</span>}</span><DeleteService lang={lang} id={v.id} /></li>))}</ul>}
            {cat && <ServiceForm lang={lang} specialistId={sp.id} role={cat.autism_role} />}
          </section>
          <section className="card">
            <h2 className="h2 mb-1">{t("Regular clinic hours", "Regular na oras ng clinic")}</h2>
            <p className="mb-3 text-xs text-muted">{t("Shown to parents as a regular schedule, not as live open slots.", "Ipinapakita bilang regular na schedule, hindi live na bakanteng slot.")}</p>
            {(hours ?? []).length > 0 && <ul className="mb-4 divide-y divide-line text-sm">{(hours ?? []).map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium">{WEEKDAYS[h.weekday][lang]}</span> {h.start_time.slice(0, 5)}–{h.end_time.slice(0, 5)} · {clinicRows.find((c) => c.id === h.clinic_id)?.name ?? "Online"}{h.verified_at ? " ✓" : ""}</span><DeleteHours lang={lang} id={h.id} /></li>))}</ul>}
            <HoursForm lang={lang} specialistId={sp.id} clinics={clinicRows.map((c) => ({ id: c.id, name: c.name }))} />
          </section>
        </div>
      )}

      {tab === "appointments" && (
        <div className="space-y-3">
          {!sp.accepts_app_requests && <Alert tone="info">{t("You're not accepting requests in the app. Turn it on in your profile.", "Hindi ka tumatanggap ng request sa app. I-on ito sa profile.")}</Alert>}
          {(requests ?? []).length ? (requests ?? []).map((r) => {
            const rs = REQUEST_STATUS[r.status];
            const ref = r.referral as unknown as { id: string; file_name: string } | null;
            return (
              <div key={r.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><p className="font-semibold">{r.child_label}{r.child_age_months != null ? ` · ${Math.floor(r.child_age_months / 12)}y ${r.child_age_months % 12}m` : ""}</p><p className="text-xs text-muted">{formatDateTime(r.created_at)}</p></div>
                  <Badge tone={rs?.tone ?? "gray"}>{rs?.label[lang] ?? r.status}</Badge>
                </div>
                {r.concerns.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{r.concerns.map((c: string) => <Badge key={c} tone="lavender">{CONCERNS.find((x) => x.key === c)?.label[lang] ?? c}</Badge>)}</div>}
                <p className="mt-2 whitespace-pre-line text-sm">{r.reason}</p>
                <p className="mt-2 text-xs text-muted">{t("Prefers", "Gusto")}: {r.preferred_mode === "either" ? t("either", "kahit alin") : r.preferred_mode}{r.preferred_times ? ` · ${r.preferred_times}` : ""} · {t("Contact", "Contact")}: {r.contact_method === "app" ? t("in the app", "sa app") : r.contact_value}</p>
                {ref && ["sent", "seen", "confirmed"].includes(r.status) && <div className="mt-2"><OpenReferral lang={lang} documentId={ref.id} requestId={r.id} name={ref.file_name} /></div>}
                {r.confirmed_starts_at && <p className="mt-2 text-sm font-medium">{t("Confirmed for", "Kumpirmado sa")} {formatDateTime(r.confirmed_starts_at)}</p>}
                {r.professional_message && <p className="mt-1 text-sm text-muted">{t("Your message", "Mensahe mo")}: {r.professional_message}</p>}
                <div className="mt-3"><RespondForm lang={lang} id={r.id} status={r.status} /></div>
              </div>
            );
          }) : <EmptyState icon="📬" title={t("No requests yet", "Wala pang request")} hint={t("Requests from parents appear here once your listing is verified.", "Lalabas dito ang mga request kapag beripikado na ang listing mo.")} />}
        </div>
      )}

      {tab === "shared" && (
        <div className="space-y-3">
          <Help title={t("Your responsibilities", "Mga responsibilidad mo")}><p>{t("Parents choose what to share and for how long. Every view is logged and visible to them. Use shared information only for this child's care, in line with the Data Privacy Act (RA 10173) and your professional code.", "Ang magulang ang pumipili kung ano at gaano katagal. Naitatala at nakikita nila ang bawat pagtingin. Gamitin lang ang impormasyon para sa pangangalaga ng batang ito (RA 10173).")}</p></Help>
          {(shares ?? []).length ? (shares ?? []).map((s) => {
            const active = s.status === "active" && Date.parse(s.expires_at) > now;
            return (
              <Link key={s.id} href={active ? `/pro/shares/${s.id}` : "#"} aria-disabled={!active} className={cn("card-interactive block p-4", !active && "pointer-events-none opacity-60")}>
                <div className="flex flex-wrap items-start justify-between gap-2"><p className="font-semibold">{s.child_label}</p><Badge tone={active ? "sage" : "gray"}>{active ? `${t("Until", "Hanggang")} ${formatDate(s.expires_at)}` : s.status === "revoked" ? t("Revoked", "Binawi") : t("Expired", "Expired")}</Badge></div>
                <div className="mt-2 flex flex-wrap gap-1">{(s.perms as { record_type: string }[]).map((p) => <Badge key={p.record_type} tone="lavender">{recordLabel(p.record_type, lang)}</Badge>)}</div>
                {s.message && <p className="mt-2 text-sm text-muted">“{s.message}”</p>}
              </Link>
            );
          }) : <EmptyState icon="📂" title={t("No shared records", "Walang shared records")} hint={t("When a parent shares records with you, they appear here.", "Lalabas dito kapag may magulang na nagbahagi ng record.")} />}
        </div>
      )}
      </>}
    </div>
  );
}

function greetingTime(lang: string) {
  const h = Number(new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", hour12: false }).format(new Date()));
  const fil = lang === "fil";
  return h < 12 ? (fil ? " · Magandang umaga" : " · Good morning") : h < 18 ? (fil ? " · Magandang hapon" : " · Good afternoon") : (fil ? " · Magandang gabi" : " · Good evening");
}

const STATUS_STEPS = ["pending", "under_review", "verified"] as const;

/** Verification status in plain words. Never shows "verified" unless the listing is verified. */
function VerificationBanner({ lang, status }: { lang: string; status: string }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const info: Record<string, { title: string; body: string; tone: string }> = {
    draft: { title: t("Finish your registration", "Tapusin ang registration"), body: t("Complete your profile and upload your licence, then submit it for verification.", "Kumpletuhin ang profile at i-upload ang licence, saka ipasa para sa verification."), tone: "bg-white" },
    pending: { title: t("Pending verification", "Naghihintay ng verification"), body: t("Your application is in the queue. Our team checks licences with the issuing body.", "Nasa pila ang application mo. Sinusuri ng team ang licence sa nag-isyu nito."), tone: "bg-[#fff4e0]" },
    under_review: { title: t("Under review", "Sinusuri"), body: t("A reviewer is checking your credentials now.", "May reviewer na sumusuri ng credentials mo ngayon."), tone: "bg-sky" },
    needs_info: { title: t("Additional information required", "Kailangan ng dagdag na impormasyon"), body: t("Please read the reviewer's note below, update your profile or documents, and resubmit.", "Basahin ang tala ng reviewer sa ibaba, i-update ang profile o dokumento, at ipasa muli."), tone: "bg-[#fff4e0]" },
    verified: { title: t("Approved", "Approved"), body: t("Your profile is verified and visible to parents in Find a Specialist.", "Beripikado ang profile mo at nakikita na ng mga magulang sa Find a Specialist."), tone: "bg-sage" },
    rejected: { title: t("Not approved", "Hindi na-approve"), body: t("See the note from our team. You can update your details and apply again.", "Tingnan ang tala ng team. Puwede mong i-update ang detalye at mag-apply ulit."), tone: "bg-pink" },
    expired: { title: t("Licence expired", "Expired ang licence"), body: t("Add your renewed licence to be listed again.", "Idagdag ang na-renew na licence para maipakita ulit."), tone: "bg-pink" },
    suspended: { title: t("Listing paused", "Naka-pause ang listing"), body: t("Please contact support.", "Makipag-ugnayan sa support."), tone: "bg-pink" },
  };
  const i = info[status] ?? info.pending;
  const reached = status === "verified" ? 3 : status === "under_review" ? 2 : ["pending", "needs_info"].includes(status) ? 1 : 0;
  return (
    <div className={cn("mt-4 rounded-2xl p-4", i.tone)} role="status">
      <p className="font-bold">{status === "verified" ? "✅ " : "🕒 "}{t("Verification status", "Status ng verification")}: {i.title}</p>
      <p className="mt-0.5 text-sm text-muted">{i.body}</p>
      <ol className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
        {STATUS_STEPS.map((s, idx) => (
          <li key={s} className={cn("rounded-full px-2 py-1", idx < reached ? "bg-white text-lavender-dark shadow-sm" : "bg-white/50 text-muted")}>
            {s === "pending" ? t("Submitted", "Naipasa") : s === "under_review" ? t("Under review", "Sinusuri") : t("Approved", "Approved")}
          </li>
        ))}
      </ol>
    </div>
  );
}

function LockedSection({ lang, status }: { lang: string; status: string }) {
  const fil = lang === "fil";
  return (
    <div className="card flex flex-col items-center py-10 text-center">
      <Mascot kind="elephant" mood="calm" size={96} />
      <h3 className="mt-2 text-lg font-bold">{fil ? "Bubukas ito kapag na-approve ka na" : "This opens once you're approved"}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{fil
        ? "Ang appointments, schedule at shared records ay para sa mga beripikadong propesyonal. Habang hinihintay, kumpletuhin ang profile, credentials at clinic mo."
        : "Appointments, schedule and shared records are for verified professionals. While you wait, complete your profile, credentials and clinic details."}</p>
      <p className="mt-2 text-xs text-muted">{fil ? "Kasalukuyang status" : "Current status"}: {VERIFY_STATUS[status]?.label[fil ? "fil" : "en"] ?? status}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {["draft", "needs_info", "rejected"].includes(status) && <Link href="/pro/register" className="btn-primary">{fil ? "Ituloy ang registration" : "Continue registration"}</Link>}
        <Link href="/professional/profile" className="btn-secondary">{fil ? "I-edit ang profile" : "Edit profile"}</Link>
      </div>
    </div>
  );
}
