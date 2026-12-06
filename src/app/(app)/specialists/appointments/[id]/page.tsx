import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession, canEdit, getChildren } from "@/lib/session";
import { CONCERNS, REQUEST_STATUS } from "@/lib/specialists/text";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Alert, Badge } from "@/components/ui";
import { SignedMedia } from "@/components/records/media";
import { SpecialistShell } from "../../_ui";
import { AppointmentControls, ConsultationForm, RequestActions } from "../../_client";

export const metadata = { title: "Appointment request" };

export default async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, profile } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { data } = await supabase.from("appointment_requests").select(
    "*, specialist:specialists(id,full_name,contact_phone,contact_email,booking_url,is_seed), referral:uploaded_documents(storage_path,file_name)," +
    "appointment:appointments!appointment_requests_appointment_id_fkey(id,starts_at,status,reminder_at,mode)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const r = data as unknown as {
    id: string; child_id: string; status: string; channel: string; child_label: string; child_age_months: number | null; concerns: string[]; reason: string;
    preferred_mode: string; preferred_times: string | null; contact_method: string; contact_value: string | null; professional_message: string | null;
    confirmed_starts_at: string | null; confirmed_mode: string | null; created_at: string; responded_at: string | null;
    specialist: { id: string; full_name: string; contact_phone: string | null; contact_email: string | null; booking_url: string | null; is_seed: boolean } | null;
    referral: { storage_path: string; file_name: string } | null;
    appointment: { id: string; starts_at: string; status: string; reminder_at: string | null; mode: string | null } | null;
  };
  const { children } = await getChildren();
  const child = children.find((c) => c.id === r.child_id);
  const editable = child ? await canEdit(child, "therapy") : false;
  const st = REQUEST_STATUS[r.status];
  const steps = r.channel === "in_app" ? ["sent", "seen", "confirmed"] : ["contacted", "confirmed"];
  const reached = r.status === "confirmed" ? steps.length : Math.max(0, steps.indexOf(r.status) + 1);

  return (
    <SpecialistShell lang={lang} tab="appointments" title={r.specialist?.full_name ?? t("Request", "Request")} subtitle={`${t("For", "Para kay")} ${r.child_label} · ${formatDate(r.created_at)}`}>
      <Link href="/specialists/appointments" className="link mb-3 inline-block text-sm">← {t("All appointments", "Lahat ng appointment")}</Link>
      {r.specialist?.is_seed && <Alert tone="warn">{t("Sample listing — no real professional will reply.", "Sample listing — walang totoong propesyonal na sasagot.")}</Alert>}
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <section className="card">
            <div className="flex items-center justify-between gap-2"><h2 className="h2">{t("Status", "Status")}</h2><Badge tone={st?.tone ?? "gray"}>{st?.label[lang] ?? r.status}</Badge></div>
            {!["cancelled", "declined"].includes(r.status) && (
              <ol className="mt-3 flex gap-2" aria-label={t("Progress", "Progreso")}>
                {steps.map((s, i) => <li key={s} className={`flex-1 rounded-full px-2 py-1 text-center text-xs ${i < reached ? "bg-lavender-strong text-white" : "bg-lavender-soft text-muted"}`} aria-current={i === reached - 1 ? "step" : undefined}>{REQUEST_STATUS[s].label[lang]}</li>)}
              </ol>
            )}
            {r.professional_message && <p className="mt-3 rounded-xl bg-sky p-3 text-sm"><span className="font-medium">{t("Message from the professional", "Mensahe ng propesyonal")}: </span>{r.professional_message}</p>}
            {r.confirmed_starts_at && <p className="mt-3 text-sm"><span className="font-medium">{t("Confirmed for", "Kumpirmado sa")}</span> {formatDateTime(r.confirmed_starts_at)}{r.confirmed_mode === "online" ? " · online" : ""}</p>}
            {r.channel === "in_app" && r.status === "sent" && <p className="mt-3 text-sm text-muted">{t("Waiting for the professional to reply. You'll get a notification.", "Hinihintay ang sagot ng propesyonal. Makakatanggap ka ng notification.")}</p>}
            {editable && <div className="mt-4"><RequestActions lang={lang} id={r.id} status={r.status} channel={r.channel} /></div>}
          </section>

          {r.appointment && (
            <section className="card">
              <h2 className="h2 mb-2">{t("Appointment", "Appointment")}</h2>
              <p className="text-sm">{formatDateTime(r.appointment.starts_at)}</p>
              {r.appointment.reminder_at && <p className="text-xs text-muted">🔔 {formatDateTime(r.appointment.reminder_at)}</p>}
              {editable && <div className="mt-3"><AppointmentControls lang={lang} id={r.appointment.id} status={r.appointment.status} reminderAt={r.appointment.reminder_at} future={new Date(r.appointment.starts_at) > new Date()} /></div>}
              {editable && r.specialist && (
                <details className="mt-4"><summary className="btn-soft inline-flex cursor-pointer">{t("Add consultation notes", "Magdagdag ng tala")}</summary>
                  <div className="mt-3"><ConsultationForm lang={lang} childId={r.child_id} appointmentId={r.appointment.id} specialistId={r.specialist.id} professionalName={r.specialist.full_name} canUpload={editable} /></div>
                </details>
              )}
            </section>
          )}

          <section className="card text-sm">
            <h2 className="h2 mb-2">{t("What you sent", "Ang ipinadala mo")}</h2>
            <dl className="grid gap-2 sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted">{t("Child", "Bata")}</dt><dd>{r.child_label}{r.child_age_months != null ? ` · ${Math.floor(r.child_age_months / 12)}y ${r.child_age_months % 12}m` : ""}</dd>
              {r.concerns.length > 0 && <><dt className="text-muted">{t("Concerns", "Alalahanin")}</dt><dd>{r.concerns.map((c) => CONCERNS.find((x) => x.key === c)?.label[lang] ?? c).join(", ")}</dd></>}
              <dt className="text-muted">{t("Reason", "Dahilan")}</dt><dd className="whitespace-pre-line">{r.reason}</dd>
              <dt className="text-muted">{t("Format", "Paraan")}</dt><dd>{r.preferred_mode === "either" ? t("Either", "Kahit alin") : r.preferred_mode === "online" ? "Online" : t("In person", "Personal")}{r.preferred_times ? ` · ${r.preferred_times}` : ""}</dd>
              {r.channel === "in_app" && <><dt className="text-muted">{t("Contact", "Contact")}</dt><dd>{r.contact_method === "app" ? t("In the app", "Sa app") : r.contact_value}</dd></>}
            </dl>
            {r.referral && <div className="mt-3"><p className="mb-1 text-muted">{t("Referral", "Referral")}</p><SignedMedia path={r.referral.storage_path} /></div>}
          </section>
        </div>
        {r.specialist && (
          <aside className="card h-fit text-sm">
            <h2 className="h2 mb-2">{t("Contact", "Contact")}</h2>
            {r.specialist.contact_phone && <p><a className="link inline-flex min-h-11 items-center" href={`tel:${r.specialist.contact_phone.replace(/[^+\d]/g, "")}`}>📞 {r.specialist.contact_phone}</a></p>}
            {r.specialist.contact_email && <p><a className="link inline-flex min-h-11 items-center break-all" href={`mailto:${r.specialist.contact_email}`}>✉️ {r.specialist.contact_email}</a></p>}
            {r.specialist.booking_url && <p><a className="link inline-flex min-h-11 items-center" href={r.specialist.booking_url} target="_blank" rel="noopener noreferrer">🔗 {t("Booking page", "Booking page")}</a></p>}
            <Link href={`/specialists/${r.specialist.id}`} className="btn-secondary mt-2 w-full">{t("View profile", "Tingnan ang profile")}</Link>
          </aside>
        )}
      </div>
    </SpecialistShell>
  );
}
