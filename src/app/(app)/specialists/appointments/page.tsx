import Link from "next/link";
import { getSession, requireChild, canEdit } from "@/lib/session";
import { REQUEST_STATUS, APPT_STATUS } from "@/lib/specialists/text";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Badge, EmptyState, Help } from "@/components/ui";
import { SignedMedia } from "@/components/records/media";
import { SpecialistShell } from "../_ui";
import { AppointmentControls, ConsultationForm, ConsultationRowActions } from "../_client";
import { BookingCard, type BookingRow } from "@/components/booking/BookingCard";

export const metadata = { title: "Specialist appointments" };

export default async function Appointments() {
  const { supabase, profile, user } = await getSession();
  const { child } = await requireChild();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const editable = await canEdit(child, "therapy");
  const now = new Date().toISOString();
  const [{ data: requests }, { data: upcoming }, { data: past }, { data: consults }, { data: bookingData }] = await Promise.all([
    supabase.from("appointment_requests").select("id,status,channel,created_at,confirmed_starts_at,child_label,specialist:specialists(full_name)").eq("parent_id", user.id).eq("child_id", child.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("appointments").select("id,title,starts_at,provider,location,status,mode,reminder_at,specialist_id").eq("child_id", child.id).gte("starts_at", now).order("starts_at").limit(20),
    supabase.from("appointments").select("id,title,starts_at,provider,status,specialist_id").eq("child_id", child.id).lt("starts_at", now).order("starts_at", { ascending: false }).limit(20),
    supabase.from("consultation_records").select("id,professional_name,consultation_date,notes,recommendations,follow_up_date,follow_up_done,document:uploaded_documents(storage_path,file_name)").eq("child_id", child.id).order("consultation_date", { ascending: false }).limit(50),
    supabase.from("appointment_bookings").select("id,status,mode,starts_at,ends_at,service,child_label,child_age_months,concerns,reason,proposed_starts_at,professional_message,parent_message,fee_quoted,specialist_id,specialist:specialists(full_name),clinic:specialist_clinics(name)")
      .eq("child_id", child.id).order("starts_at", { ascending: false }).limit(50),
  ]);
  const bookings: BookingRow[] = (bookingData ?? []).map((b) => ({
    ...b, specialist_name: (b.specialist as unknown as { full_name: string } | null)?.full_name, clinic_name: (b.clinic as unknown as { name: string } | null)?.name ?? null,
  })) as unknown as BookingRow[];
  const activeBookings = bookings.filter((b) => ["pending", "confirmed", "alternative_proposed", "reschedule_requested"].includes(b.status) && Date.parse(b.starts_at) > Date.now() - 86400000);
  const pastBookings = bookings.filter((b) => !activeBookings.includes(b));
  type Req = { id: string; status: string; channel: string; created_at: string; confirmed_starts_at: string | null; child_label: string; specialist: { full_name: string } | null };
  const reqs = (requests ?? []) as unknown as Req[];
  const openReqs = reqs.filter((r) => ["sent", "seen", "contacted"].includes(r.status));
  const dueFollowUps = (consults ?? []).filter((c) => c.follow_up_date && !c.follow_up_done);

  return (
    <SpecialistShell lang={lang} tab="appointments" subtitle={t(`Requests, visits and follow-ups for ${child.name}.`, `Mga request, konsultasyon at follow-up para kay ${child.name}.`)}>
      {bookings.length > 0 && (
        <section className="mb-4">
          <h2 className="h2 mb-3">{t("Bookings", "Mga booking")}</h2>
          {activeBookings.length > 0 ? <div className="grid gap-3 lg:grid-cols-2">{activeBookings.map((b) => <BookingCard key={b.id} lang={lang} row={b} role="parent" />)}</div>
            : <p className="text-sm text-muted">{t("No active bookings.", "Walang aktibong booking.")}</p>}
          {pastBookings.length > 0 && (
            <Help className="mt-3" title={`${t("Past and cancelled bookings", "Mga nakaraan at kinanselang booking")} (${pastBookings.length})`}>
              <div className="grid gap-3 lg:grid-cols-2">{pastBookings.map((b) => <BookingCard key={b.id} lang={lang} row={b} role="parent" />)}</div>
            </Help>
          )}
        </section>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="h2 mb-3">{t("Upcoming", "Paparating")}</h2>
          {(upcoming ?? []).length ? (
            <ul className="space-y-3">
              {(upcoming ?? []).map((a) => (
                <li key={a.id} className="rounded-2xl border border-line p-3">
                  <p className="font-medium">{a.title}</p>
                  <p className="text-sm text-muted">{formatDateTime(a.starts_at)}{a.mode === "online" ? " · online" : a.location ? ` · ${a.location}` : ""}</p>
                  {a.reminder_at && <p className="text-xs text-muted">🔔 {t("Reminder", "Paalala")}: {formatDateTime(a.reminder_at)}</p>}
                  {editable && <div className="mt-2"><AppointmentControls lang={lang} id={a.id} status={a.status ?? "scheduled"} reminderAt={a.reminder_at} future /></div>}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{t("No upcoming appointments.", "Walang paparating na appointment.")}</p>}
        </section>

        <section className="card">
          <div className="mb-3 flex items-center justify-between"><h2 className="h2">{t("Requests", "Mga request")}</h2><Link href="/specialists/search" className="link text-sm">{t("Find a specialist", "Maghanap")} →</Link></div>
          {reqs.length ? (
            <ul className="divide-y divide-line">
              {reqs.map((r) => (
                <li key={r.id}>
                  <Link href={`/specialists/appointments/${r.id}`} className="-mx-2 flex min-h-14 items-center justify-between gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-lavender-soft/60">
                    <span className="min-w-0"><span className="block truncate font-medium">{r.specialist?.full_name ?? t("Professional", "Propesyonal")}</span>
                      <span className="text-xs text-muted">{r.channel === "in_app" ? t("In-app request", "Request sa app") : t("Contacted directly", "Direktang kinontak")} · {formatDate(r.created_at)}</span></span>
                    <Badge tone={REQUEST_STATUS[r.status]?.tone ?? "gray"}>{REQUEST_STATUS[r.status]?.label[lang] ?? r.status}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon="📅" title={t("No requests yet", "Wala pang request")} hint={t("Open a specialist's profile to send a request or track a clinic booking.", "Buksan ang profile ng espesyalista para mag-request o subaybayan ang booking.")} />}
          {openReqs.length > 0 && <p className="mt-2 text-xs text-muted">{openReqs.length} {t("waiting for a reply or date", "naghihintay ng sagot o petsa")}</p>}
        </section>
      </div>

      <section className="card mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2">{t("Consultation notes & follow-ups", "Tala ng konsultasyon at follow-up")}</h2>
          {dueFollowUps.length > 0 && <Badge tone="amber">{dueFollowUps.length} {t("follow-up(s) pending", "follow-up na nakabinbin")}</Badge>}
        </div>
        <p className="mb-3 text-xs text-muted">{t("Your own notes from visits. These are separate from notes a professional writes in their portal.", "Sarili mong tala mula sa konsultasyon. Hiwalay ito sa tala na isinusulat ng propesyonal sa portal nila.")}</p>
        {editable && <Help className="mb-4" title={t("➕ Add notes from a visit", "➕ Magdagdag ng tala mula sa konsultasyon")}><ConsultationForm lang={lang} childId={child.id} canUpload={editable} /></Help>}
        {(consults ?? []).length ? (
          <ul className="space-y-3">
            {(consults ?? []).map((c) => {
              const doc = c.document as unknown as { storage_path: string; file_name: string } | null;
              return (
                <li key={c.id} className="rounded-2xl border border-line p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="font-medium">{c.professional_name || t("Consultation", "Konsultasyon")}</p><p className="text-xs text-muted">{formatDate(c.consultation_date)}</p></div>
                    {c.follow_up_date && <Badge tone={c.follow_up_done ? "sage" : "amber"}>{t("Follow-up", "Follow-up")} {formatDate(c.follow_up_date)}</Badge>}
                  </div>
                  {c.notes && <p className="mt-2 whitespace-pre-line text-sm">{c.notes}</p>}
                  {c.recommendations && <div className="mt-2 rounded-xl bg-sage/60 p-2 text-sm"><span className="font-medium">{t("Recommendations", "Rekomendasyon")}: </span><span className="whitespace-pre-line">{c.recommendations}</span></div>}
                  {doc && <div className="mt-2"><SignedMedia path={doc.storage_path} /></div>}
                  {editable && <div className="mt-2"><ConsultationRowActions lang={lang} id={c.id} followUpDone={c.follow_up_done} hasFollowUp={!!c.follow_up_date} /></div>}
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-muted">{t("No consultation notes yet.", "Wala pang tala ng konsultasyon.")}</p>}
      </section>

      {(past ?? []).length > 0 && (
        <section className="card mt-4">
          <h2 className="h2 mb-3">{t("History", "Kasaysayan")}</h2>
          <ul className="divide-y divide-line text-sm">
            {(past ?? []).map((a) => <li key={a.id} className="flex justify-between gap-2 py-2"><span>{a.title}<span className="block text-xs text-muted">{formatDateTime(a.starts_at)}</span></span>
              <span className="flex items-center gap-2"><Badge tone="gray">{APPT_STATUS[a.status ?? "scheduled"]?.[lang]}</Badge>{editable && <AppointmentControls lang={lang} id={a.id} status={a.status ?? "scheduled"} reminderAt={null} future={false} />}</span></li>)}
          </ul>
        </section>
      )}
    </SpecialistShell>
  );
}
