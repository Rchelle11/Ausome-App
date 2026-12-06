import Link from "next/link";
import { MessageButton } from "@/components/messages/MessageButton";
import { notFound } from "next/navigation";
import { CalendarPlus, ExternalLink, Globe, Mail, MapPin, Phone, ShieldCheck, Video } from "lucide-react";
import { getPlan, getSession } from "@/lib/session";
import { PlusGate } from "@/components/billing/PlusGate";
import { photoUrls, type Category } from "@/lib/specialists/data";
import { CREDENTIAL_TYPES, feeRange, langName, PAYMENTS, regionName, ROLE_NOTE, SERVICES, WEEKDAYS } from "@/lib/specialists/text";
import { formatDate } from "@/lib/utils";
import { Alert, Badge, Help } from "@/components/ui";
import { Avatar, SpecialistShell } from "../_ui";
import { FavoriteButton } from "../_client";

export const metadata = { title: "Specialist profile" };

type Loc = { address_line: string; barangay: string | null; city: string; province: string | null; region: string; maps_url: string | null; is_primary: boolean };
type Clinic = { id: string; name: string; kind: string; role: string | null; phone: string | null; position: number; verified_at: string | null; locations: Loc[] };

const BOOKING: Record<string, [string, string]> = {
  phone: ["Call the clinic", "Tumawag sa clinic"], email: ["Send an email", "Mag-email"], website: ["Book on their website", "Mag-book sa website nila"],
  clinic_secretary: ["Through the clinic secretary", "Sa secretary ng clinic"], walk_in: ["Walk in during clinic hours", "Walk-in sa oras ng clinic"], in_app: ["Send a request in LittleSteps", "Magpadala ng request sa LittleSteps"],
};

export default async function SpecialistProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, profile, user } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const { data: s } = await supabase.from("specialists").select(
    "*, category:specialist_categories(id,slug,emoji,name_en,name_fil,autism_role,scope_en,scope_fil,position)," +
    "clinics:specialist_clinics(id,name,kind,role,phone,position,verified_at,locations:clinic_locations(address_line,barangay,city,province,region,maps_url,is_primary))," +
    "services:specialist_services(id,service,description,mode,duration_min,fee_min,fee_max,fee_verified_at)," +
    "hours:specialist_availability(id,clinic_id,weekday,start_time,end_time,mode,notes,verified_at)").eq("id", id).maybeSingle();
  if (!s) notFound();
  if ((s as unknown as { user_id: string | null }).user_id !== user.id && !(await getPlan()).plus) {
    return <PlusGate lang={lang} feature={fil ? "Kasama sa Plus ang buong profile ng propesyonal, kredensyal, clinic, booking at mensahe. Makikita mo pa rin ang dati mong appointment sa Mga Appointment." : "Full professional profiles, credentials, clinics, booking and messaging are part of Plus. Your past appointments stay in Appointments."} />;
  }
  const sp = s as unknown as Record<string, unknown> & {
    id: string; full_name: string; credentials_suffix: string | null; photo_path: string | null; status: string; user_id: string | null;
    bio: string | null; scope_of_practice: string | null; training: string | null; years_experience: number | null; autism_experience: string | null; languages: string[];
    offers_online: boolean; offers_in_person: boolean; contact_phone: string | null; contact_email: string | null; website: string | null;
    booking_method: string | null; booking_url: string | null; booking_notes: string | null; fee_min: number | null; fee_max: number | null; fee_notes: string | null;
    fees_verified_at: string | null; payment_options: string[]; payment_verified_at: string | null; accepts_app_requests: boolean; accepts_record_sharing: boolean;
    is_seed: boolean; founding_professional?: boolean; verified_at: string | null; last_reviewed_at: string | null; category: Category;
    clinics: Clinic[]; services: { id: string; service: string; description: string | null; mode: string; duration_min: number | null; fee_min: number | null; fee_max: number | null; fee_verified_at: string | null }[];
    hours: { id: string; clinic_id: string | null; weekday: number; start_time: string; end_time: string; mode: string; notes: string | null; verified_at: string | null }[];
  };
  const [{ data: creds }, { data: fav }, urls, { data: bookable }, { count: relCount }] = await Promise.all([
    supabase.rpc("specialist_public_credentials", { p_specialist: id }),
    supabase.from("specialist_favorites").select("id").eq("user_id", user.id).eq("specialist_id", id).maybeSingle(),
    photoUrls([sp.photo_path]),
    supabase.rpc("booking_open", { p_specialist: id }),
    supabase.from("appointment_bookings").select("id", { count: "exact", head: true }).eq("parent_id", user.id).eq("specialist_id", id),
  ]);
  const credentials = (creds ?? []) as { id: string; credential_type: string; title: string; issuing_body: string; number_hint: string | null; verified_at: string | null; expires_on: string | null }[];
  const listed = sp.status === "verified";
  const isOwner = sp.user_id === user.id;
  const autismTrainingVerified = credentials.some((c) => c.credential_type === "autism_training");
  const role = sp.category.autism_role;
  const clinics = [...sp.clinics].sort((a, b) => a.position - b.position);
  const hours = [...sp.hours].sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
  const inApp = sp.accepts_app_requests && !!sp.user_id;
  const t = (en: string, f: string) => (fil ? f : en);

  return (
    <SpecialistShell lang={lang} tab="directory">
      <Link href="/specialists/search" className="link mb-3 inline-block text-sm">← {t("Back to results", "Bumalik sa resulta")}</Link>
      {!listed && <Alert tone="warn" title={t("Not visible to parents", "Hindi nakikita ng mga magulang")}>{isOwner ? t("This is a preview of your listing. Parents will see it once it's verified.", "Preview ito ng listing mo. Makikita ito ng mga magulang kapag beripikado na.") : t("This listing is not currently in the directory.", "Wala sa direktoryo ang listing na ito ngayon.")}</Alert>}

      <div className="card mt-3 flex flex-col gap-4 sm:flex-row sm:items-start">
        <Avatar url={sp.photo_path ? urls[sp.photo_path] ?? null : null} name={sp.full_name} size="h-24 w-24" />
        <div className="min-w-0 flex-1">
          <h2 className="h1">{sp.full_name}{sp.credentials_suffix ? `, ${sp.credentials_suffix}` : ""}</h2>
          <p className="mt-0.5 text-muted">{sp.category.emoji} {fil ? sp.category.name_fil : sp.category.name_en}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sp.is_seed && <Badge tone="amber">{t("Sample listing — not a real professional", "Sample lang — hindi totoong propesyonal")}</Badge>}
            {listed && <Badge tone="sage"><ShieldCheck className="mr-1 inline h-3 w-3" aria-hidden />{t("Licence verified", "Beripikadong licence")}{sp.verified_at ? ` · ${formatDate(sp.verified_at)}` : ""}</Badge>}
            {listed && sp.founding_professional === true && <Badge tone="cream" className="text-amber-900">★ {t("Founding Professional", "Founding Professional")}</Badge>}
            {autismTrainingVerified && <Badge tone="lavender">{t("Autism training verified", "Beripikadong autism training")}</Badge>}
            {sp.offers_online && <Badge tone="sky"><Video className="mr-1 inline h-3 w-3" aria-hidden />Online</Badge>}
            {sp.offers_in_person && <Badge tone="cream">{t("In person", "Personal")}</Badge>}
          </div>
          <p className="mt-2 text-sm"><Globe className="mr-1 inline h-4 w-4 text-muted" aria-hidden />{sp.languages.map(langName).join(", ")}</p>
        </div>
        <div className="flex flex-col gap-2 sm:w-52">
          {listed && !isOwner && bookable && <Link href={`/specialists/${id}/book`} className="btn-primary"><CalendarPlus className="h-4 w-4" aria-hidden />{t("Book a time", "Mag-book ng oras")}</Link>}
          {listed && !isOwner && !bookable && (inApp
            ? <Link href={`/specialists/${id}/request`} className="btn-primary"><CalendarPlus className="h-4 w-4" aria-hidden />{t("Request appointment", "Mag-request ng appointment")}</Link>
            : <Link href={`/specialists/${id}/request`} className="btn-primary"><CalendarPlus className="h-4 w-4" aria-hidden />{t("Contact & track", "Kontakin at subaybayan")}</Link>)}
          {!isOwner && sp.user_id && (relCount ?? 0) > 0 && <MessageButton lang={lang} specialistId={id} />}
          {listed && <FavoriteButton id={id} saved={!!fav} lang={lang} />}
          {listed && sp.accepts_record_sharing && sp.user_id && !isOwner && <Link href={`/specialists/sharing?specialist=${id}`} className="btn-ghost">{t("Share records", "Mag-share ng record")}</Link>}
          {isOwner && <Link href="/pro" className="btn-secondary">{t("Edit in portal", "I-edit sa portal")}</Link>}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <section className="card">
            <h3 className="h2 mb-2">{t("Role in autism care", "Papel sa autism care")}</h3>
            <p className="text-sm">{fil ? sp.category.scope_fil : sp.category.scope_en}</p>
            <p className="mt-2 rounded-xl bg-lavender-soft p-3 text-sm">{ROLE_NOTE[role][lang]}</p>
            {!autismTrainingVerified && listed && <p className="mt-2 text-xs text-muted">{t("A verified licence confirms they may practise their profession. It does not by itself confirm specialised autism training.", "Kinukumpirma ng beripikadong licence na puwede silang magpraktis. Hindi nito mismo kinukumpirma ang espesyal na autism training.")}</p>}
          </section>

          {(sp.bio || sp.scope_of_practice || sp.training || sp.autism_experience || sp.years_experience != null) && (
            <section className="card space-y-3">
              <h3 className="h2">{t("About", "Tungkol")}</h3>
              <p className="text-xs text-muted">{t("Written by the professional.", "Isinulat ng propesyonal.")}</p>
              {sp.bio && <p className="whitespace-pre-line text-sm">{sp.bio}</p>}
              {sp.years_experience != null && <p className="text-sm"><span className="font-semibold">{t("Years of experience:", "Taon ng karanasan:")}</span> {sp.years_experience} {t("(self-reported)", "(ayon sa propesyonal)")}</p>}
              {sp.scope_of_practice && <div><h4 className="text-sm font-semibold">{t("Scope of practice", "Saklaw ng praktis")}</h4><p className="whitespace-pre-line text-sm">{sp.scope_of_practice}</p></div>}
              {sp.training && <div><h4 className="text-sm font-semibold">{t("Training", "Training")}</h4><p className="whitespace-pre-line text-sm">{sp.training}</p></div>}
              {sp.autism_experience && <div><h4 className="text-sm font-semibold">{t("Experience with autistic children", "Karanasan sa mga batang autistic")}</h4><p className="whitespace-pre-line text-sm">{sp.autism_experience}</p></div>}
            </section>
          )}

          <section className="card">
            <h3 className="h2 mb-2">{t("Verified credentials", "Beripikadong credentials")}</h3>
            {credentials.length ? (
              <ul className="divide-y divide-line">
                {credentials.map((c) => (
                  <li key={c.id} className="py-2 text-sm">
                    <p className="font-medium">{c.title}</p>
                    <p className="text-muted">{CREDENTIAL_TYPES[c.credential_type]?.[lang]} · {c.issuing_body}{c.number_hint ? ` · No. ${c.number_hint}` : ""}</p>
                    <p className="text-xs text-muted">{c.verified_at && `${t("Checked", "Nasuri")} ${formatDate(c.verified_at)}`}{c.expires_on && ` · ${t("valid until", "valid hanggang")} ${formatDate(c.expires_on)}`}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">{t("No verified credentials to show.", "Walang beripikadong credential na maipapakita.")}</p>}
            <p className="mt-2 text-xs text-muted">{t("Numbers are partly hidden. Documents are kept private and only seen by our verification team.", "Bahagyang nakatago ang mga numero. Pribado ang mga dokumento at verification team lang ang nakakakita.")}</p>
          </section>

          {sp.services.length > 0 && (
            <section className="card">
              <h3 className="h2 mb-2">{t("Services", "Mga serbisyo")}</h3>
              <ul className="divide-y divide-line">
                {sp.services.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                    <div><p className="font-medium">{SERVICES[v.service]?.[lang] ?? v.service}</p>{v.description && <p className="text-muted">{v.description}</p>}
                      <p className="text-xs text-muted">{v.mode === "both" ? t("In person or online", "Personal o online") : v.mode === "online" ? "Online" : t("In person", "Personal")}{v.duration_min ? ` · ${v.duration_min} min` : ""}</p></div>
                    {v.fee_verified_at && (v.fee_min != null || v.fee_max != null) && <span className="text-right"><span className="font-semibold">{feeRange(v.fee_min, v.fee_max)}</span><span className="block text-xs text-muted">{t("checked", "nasuri")} {formatDate(v.fee_verified_at)}</span></span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {clinics.length > 0 && (
            <section className="card">
              <h3 className="h2 mb-2">{t("Clinics", "Mga clinic")}</h3>
              <ul className="space-y-2">
                {clinics.map((c) => {
                  const loc = c.locations.find((l) => l.is_primary) ?? c.locations[0];
                  return (
                    <li key={c.id}>
                      <Link href={`/specialists/clinic/${c.id}`} className="card-interactive flex items-start gap-3 p-3">
                        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-lavender-dark" aria-hidden />
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="font-medium">{c.name}</span> {c.verified_at && <Badge tone="sage">{t("Clinic verified", "Beripikadong clinic")}</Badge>}
                          {loc && <span className="block text-muted">{[loc.address_line, loc.barangay, loc.city, regionName(loc.region)].filter(Boolean).join(", ")}</span>}
                        </span>
                        <span aria-hidden className="text-muted">›</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <section className="card">
            <h3 className="h2 mb-2">{t("How to book", "Paano mag-book")}</h3>
            {sp.booking_method && <p className="text-sm font-medium">{BOOKING[sp.booking_method]?.[fil ? 1 : 0]}</p>}
            {sp.booking_notes && <p className="mt-1 whitespace-pre-line text-sm text-muted">{sp.booking_notes}</p>}
            <ul className="mt-3 space-y-2 text-sm">
              {sp.contact_phone && <li><a className="link inline-flex min-h-11 items-center gap-2" href={`tel:${sp.contact_phone.replace(/[^+\d]/g, "")}`}><Phone className="h-4 w-4" aria-hidden />{sp.contact_phone}</a></li>}
              {sp.contact_email && <li><a className="link inline-flex min-h-11 items-center gap-2 break-all" href={`mailto:${sp.contact_email}`}><Mail className="h-4 w-4" aria-hidden />{sp.contact_email}</a></li>}
              {sp.booking_url && <li><a className="link inline-flex min-h-11 items-center gap-2" href={sp.booking_url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" aria-hidden />{t("Booking page", "Booking page")}</a></li>}
              {sp.website && <li><a className="link inline-flex min-h-11 items-center gap-2" href={sp.website} target="_blank" rel="noopener noreferrer"><Globe className="h-4 w-4" aria-hidden />{t("Website", "Website")}</a></li>}
            </ul>
            <p className="mt-2 text-xs text-muted">{inApp
              ? t("You can also send a request in the app. The professional confirms the time.", "Puwede ka ring magpadala ng request sa app. Ang propesyonal ang magkukumpirma ng oras.")
              : t("LittleSteps doesn't book for this clinic. Contact them directly, then track it in Appointments.", "Hindi nagbo-book ang LittleSteps para sa clinic na ito. Kontakin sila, tapos subaybayan sa Appointments.")}</p>
          </section>

          {hours.length > 0 && (
            <section className="card">
              <h3 className="h2 mb-1">{t("Clinic hours", "Oras ng clinic")}</h3>
              <p className="mb-2 text-xs text-muted">{t("Regular schedule shared by the clinic, not live open slots. Confirm with the clinic.", "Regular na schedule ng clinic, hindi live na bakanteng slot. Kumpirmahin sa clinic.")}</p>
              <ul className="space-y-1 text-sm">
                {hours.map((h) => (
                  <li key={h.id} className="flex justify-between gap-2"><span className="font-medium">{WEEKDAYS[h.weekday][lang]}</span>
                    <span className="text-right">{h.start_time.slice(0, 5)}–{h.end_time.slice(0, 5)}{h.mode === "online" ? " · online" : ""}{h.verified_at ? " ✓" : ""}</span></li>
                ))}
              </ul>
              {hours.some((h) => h.verified_at) && <p className="mt-2 text-xs text-muted">✓ {t("checked with the clinic", "nasuri sa clinic")}</p>}
            </section>
          )}

          <section className="card">
            <h3 className="h2 mb-2">{t("Fees & payment", "Bayad")}</h3>
            {sp.fees_verified_at && (sp.fee_min != null || sp.fee_max != null) ? (
              <p className="text-sm"><span className="font-semibold">{feeRange(sp.fee_min, sp.fee_max)}</span> {t("consultation", "konsultasyon")}{sp.fee_notes ? ` · ${sp.fee_notes}` : ""}
                <span className="block text-xs text-muted">{t("Checked", "Nasuri")} {formatDate(sp.fees_verified_at)}. {t("Fees can change.", "Puwedeng magbago ang bayad.")}</span></p>
            ) : <p className="text-sm text-muted">{t("Fees not verified yet. Ask the clinic.", "Hindi pa beripikado ang bayad. Itanong sa clinic.")}</p>}
            {sp.payment_verified_at && sp.payment_options.length > 0 && <p className="mt-2 text-sm">{t("Payment", "Bayad sa")}: {sp.payment_options.map((p) => PAYMENTS[p] ?? p).join(", ")}</p>}
          </section>

          <Help title={t("Before you go", "Bago pumunta")}>
            <p>{t("Bring your child's records, a list of your observations and any referral letter. The development guide can help you prepare.", "Dalhin ang mga record ng anak mo, listahan ng obserbasyon at referral letter kung mayroon. Makakatulong ang development guide sa paghahanda.")}</p>
            <Link href="/development/prepare" className="link mt-2 inline-block">{t("Prepare for the visit", "Maghanda sa konsultasyon")} →</Link>
          </Help>
          {sp.last_reviewed_at && <p className="text-xs text-muted">{t("Listing last reviewed", "Huling nasuri ang listing")} {formatDate(sp.last_reviewed_at)}</p>}
        </aside>
      </div>
    </SpecialistShell>
  );
}
