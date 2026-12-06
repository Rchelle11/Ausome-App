import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getCategories } from "@/lib/specialists/data";
import { CREDENTIAL_TYPES, regionName, SERVICES, VERIFY_STATUS, WEEKDAYS } from "@/lib/specialists/text";
import { cn, formatDate } from "@/lib/utils";
import { Alert, Badge } from "@/components/ui";
import {
  ClinicActions, CredentialItemActions, DeleteHours, DeleteService, HoursForm, ListingForm, NewClinic, NewCredential, PhotoUpload,
  ServiceForm, StepContinue, SubmitListingButton, type ClinicRow, type CredentialRow, type ListingValues,
} from "../ProClient";

export const metadata = { title: "Professional registration" };

const STEPS = [
  { en: "Basic information", fil: "Pangunahing impormasyon" },
  { en: "Professional details", fil: "Detalye ng propesyon" },
  { en: "Clinic and schedule", fil: "Clinic at schedule" },
  { en: "Documents", fil: "Mga dokumento" },
  { en: "Review and submit", fil: "Suriin at ipasa" },
];

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { step: raw } = await searchParams;
  const { supabase, profile, user } = await getSession();
  const lang = profile.language;
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const categories = await getCategories();
  const catOptions = categories.map((c) => ({ id: c.id, label: `${c.emoji} ${fil ? c.name_fil : c.name_en}` }));
  const { data: sp } = await supabase.from("specialists").select("*").eq("user_id", user.id).maybeSingle();

  // Already submitted or listed: manage from the portal instead.
  if (sp && !["draft", "rejected", "needs_info", "expired"].includes(sp.status)) redirect("/pro");

  const reached = sp ? Math.max(2, sp.registration_step as number) : 1;
  const want = Number(raw) || reached;
  const step = Math.min(Math.max(1, want), reached);

  const initial: ListingValues | null = sp ? {
    category_id: sp.category_id, full_name: sp.full_name, credentials_suffix: sp.credentials_suffix, professional_title: sp.professional_title,
    bio: sp.bio, scope_of_practice: sp.scope_of_practice, training: sp.training, years_experience: sp.years_experience ?? null, autism_experience: sp.autism_experience, focus_areas: sp.focus_areas,
    languages: sp.languages, offers_in_person: sp.offers_in_person, offers_online: sp.offers_online, contact_phone: sp.contact_phone,
    contact_email: sp.contact_email, website: sp.website, booking_method: sp.booking_method, booking_url: sp.booking_url, booking_notes: sp.booking_notes,
    fee_min: sp.fee_min, fee_max: sp.fee_max, fee_notes: sp.fee_notes, payment_options: sp.payment_options,
    accepts_app_requests: sp.accepts_app_requests, accepts_record_sharing: sp.accepts_record_sharing,
  } : prefill(user.user_metadata, user.email ?? null, categories.map((c) => c.id));

  const [creds, clinics, services, hours] = sp ? await Promise.all([
    supabase.from("specialist_credentials").select("id,credential_type,title,issuing_body,credential_number,issued_on,expires_on,document_path,is_primary,status,review_notes").eq("specialist_id", sp.id).order("is_primary", { ascending: false }),
    supabase.from("specialist_clinics").select("id,name,kind,role,phone,email,website,schedule_notes,verified_at,position,locations:clinic_locations(address_line,barangay,city,province,region,postal_code,latitude,longitude,maps_url,is_primary)").eq("specialist_id", sp.id).order("position"),
    supabase.from("specialist_services").select("id,service,fee_min,fee_max").eq("specialist_id", sp.id).order("created_at"),
    supabase.from("specialist_availability").select("id,clinic_id,weekday,start_time,end_time").eq("specialist_id", sp.id).order("weekday").order("start_time"),
  ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const credList = (creds.data ?? []) as CredentialRow[];
  const clinicRows: ClinicRow[] = (clinics.data ?? []).map((c) => {
    const locs = (c.locations ?? []) as unknown as (NonNullable<ClinicRow["loc"]> & { is_primary: boolean })[];
    const loc = locs.find((l) => l.is_primary) ?? locs[0] ?? null;
    return { id: c.id, name: c.name, kind: c.kind, role: c.role, phone: c.phone, email: c.email, website: c.website, schedule_notes: c.schedule_notes, verified_at: c.verified_at, loc };
  });
  const cat = categories.find((c) => c.id === sp?.category_id);
  const hasPrimary = credList.some((c) => c.is_primary);
  const hasPractice = clinicRows.length > 0 || !!sp?.offers_online;
  const href = (n: number) => `/pro/register?step=${n}`;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="h1">💼 {t("Join the LittleSteps Professional Network", "Sumali sa LittleSteps Professional Network")}</h1>
      <p className="mt-1 text-sm text-muted">{t("Free for professionals. Your progress is saved as a draft — you can stop and come back any time.", "Libre para sa mga propesyonal. Naka-save bilang draft ang progreso mo — puwede kang huminto at bumalik anumang oras.")}</p>

      <nav aria-label={t("Registration steps", "Mga hakbang")} className="my-5">
        <ol className="grid grid-cols-5 gap-1.5">
          {STEPS.map((s, i) => {
            const n = i + 1;
            const can = n <= reached;
            const inner = (
              <>
                <span className={cn("mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold",
                  n === step ? "bg-lavender-strong text-white" : n < reached ? "bg-sage text-green-900" : "bg-lavender-soft text-muted")}>{n < reached && n !== step ? "✓" : n}</span>
                <span className="mt-1 hidden text-xs sm:block">{s[lang]}</span>
              </>
            );
            return (
              <li key={n} className="text-center">
                {can ? <Link href={href(n)} aria-current={n === step ? "step" : undefined} className="block rounded-xl p-1 hover:bg-lavender-soft">{inner}</Link>
                  : <span className="block p-1 opacity-60">{inner}</span>}
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-center text-sm font-semibold sm:hidden">{t("Step", "Hakbang")} {step}/5 · {STEPS[step - 1][lang]}</p>
      </nav>

      {sp?.status === "needs_info" && sp.status_note && <div className="mb-4"><Alert tone="warn" title={t("Additional information required", "Kailangan ng dagdag na impormasyon")}>{sp.status_note}</Alert></div>}
      {sp?.status === "rejected" && sp.status_note && <div className="mb-4"><Alert tone="warn" title={t("Note from the verification team", "Tala mula sa verification team")}>{sp.status_note}</Alert></div>}

      {step === 1 && (
        <div className="card">
          <ListingForm lang={lang} categories={catOptions} initial={initial} verified={false} sections={["identity", "contact"]} step={1} next={href(2)} submitLabel={t("Save and continue", "I-save at magpatuloy")} />
        </div>
      )}

      {step === 2 && sp && (
        <div className="space-y-4">
          <div className="card"><h2 className="h2 mb-2">{t("Photo", "Litrato")}</h2><p className="mb-2 text-xs text-muted">{t("Optional. A clear, professional headshot.", "Opsyonal. Malinaw at propesyonal na litrato.")}</p><PhotoUpload lang={lang} specialistId={sp.id} hasPhoto={!!sp.photo_path} /></div>
          <div className="card"><ListingForm lang={lang} categories={catOptions} initial={initial} verified={false} sections={["practice"]} step={2} next={href(3)} submitLabel={t("Save and continue", "I-save at magpatuloy")} /></div>
        </div>
      )}

      {step === 3 && sp && (
        <div className="space-y-4">
          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="h2">{t("Clinics", "Mga clinic")}</h2><NewClinic lang={lang} specialistId={sp.id} /></div>
            {clinicRows.length ? <ul className="space-y-3">{clinicRows.map((c) => (
              <li key={c.id} className="rounded-2xl border border-line p-3">
                <p className="font-medium">{c.name}</p>{c.loc && <p className="text-sm text-muted">{[c.loc.address_line, c.loc.city, regionName(c.loc.region)].filter(Boolean).join(", ")}</p>}
                <div className="mt-2"><ClinicActions lang={lang} row={c} specialistId={sp.id} /></div>
              </li>))}</ul> : <p className="text-sm text-muted">{t("Add at least one clinic, or offer online consultations in step 2.", "Magdagdag ng kahit isang clinic, o mag-alok ng online na konsultasyon sa hakbang 2.")}</p>}
          </section>
          <section className="card">
            <h2 className="h2 mb-3">{t("Regular clinic hours", "Regular na oras ng clinic")}</h2>
            {(hours.data ?? []).length > 0 && <ul className="mb-4 divide-y divide-line text-sm">{(hours.data ?? []).map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-2 py-2"><span><span className="font-medium">{WEEKDAYS[h.weekday][lang]}</span> {h.start_time.slice(0, 5)}–{h.end_time.slice(0, 5)} · {clinicRows.find((c) => c.id === h.clinic_id)?.name ?? "Online"}</span><DeleteHours lang={lang} id={h.id} /></li>))}</ul>}
            <HoursForm lang={lang} specialistId={sp.id} clinics={clinicRows.map((c) => ({ id: c.id, name: c.name }))} />
          </section>
          <section className="card">
            <h2 className="h2 mb-3">{t("Services", "Mga serbisyo")}</h2>
            {(services.data ?? []).length > 0 && <ul className="mb-4 divide-y divide-line text-sm">{(services.data ?? []).map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 py-2"><span className="font-medium">{SERVICES[v.service]?.[lang] ?? v.service}</span><DeleteService lang={lang} id={v.id} /></li>))}</ul>}
            {cat && <ServiceForm lang={lang} specialistId={sp.id} role={cat.autism_role} />}
          </section>
          <div className="card"><ListingForm lang={lang} categories={catOptions} initial={initial} verified={false} sections={["fees"]} step={3} next={href(4)} submitLabel={t("Save fees and continue", "I-save ang bayad at magpatuloy")} /></div>
        </div>
      )}

      {step === 4 && sp && (
        <div className="space-y-4">
          <Alert tone="info" title={t("Your documents stay private", "Pribado ang mga dokumento mo")}>
            {t("Only you and the LittleSteps verification team can open them. Add your PRC licence and mark it as primary. Verification is free.", "Ikaw at ang verification team lang ang makakabukas nito. Idagdag ang PRC licence at markahan itong pangunahin. Libre ang verification.")}
          </Alert>
          <NewCredential lang={lang} specialistId={sp.id} />
          {credList.map((c) => (
            <div key={c.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="font-semibold">{c.title} {c.is_primary && <Badge tone="lavender">{t("Primary", "Pangunahin")}</Badge>}</p>
                  <p className="text-sm text-muted">{CREDENTIAL_TYPES[c.credential_type]?.[lang]} · {c.issuing_body}</p>
                  {c.expires_on && <p className="text-xs text-muted">{t("Valid until", "Valid hanggang")} {formatDate(c.expires_on)}</p>}</div>
                <Badge tone={VERIFY_STATUS[c.status]?.tone ?? "gray"}>{VERIFY_STATUS[c.status]?.label[lang] ?? c.status}</Badge>
              </div>
              {!c.document_path && <p className="mt-2 text-xs text-amber-800">{t("No document attached yet.", "Wala pang dokumento.")}</p>}
              <div className="mt-3"><CredentialItemActions lang={lang} row={c} specialistId={sp.id} /></div>
            </div>
          ))}
          <div className="flex justify-end"><StepContinue lang={lang} step={4} next={href(5)} /></div>
        </div>
      )}

      {step === 5 && sp && (
        <div className="card space-y-4">
          <h2 className="h2">{t("Review your application", "Suriin ang application")}</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-muted">{t("Name", "Pangalan")}</dt><dd className="font-medium">{sp.full_name}{sp.credentials_suffix ? `, ${sp.credentials_suffix}` : ""}</dd></div>
            <div><dt className="text-muted">{t("Profession", "Propesyon")}</dt><dd className="font-medium">{cat ? `${cat.emoji} ${fil ? cat.name_fil : cat.name_en}` : "—"}</dd></div>
            <div><dt className="text-muted">{t("Clinics", "Mga clinic")}</dt><dd>{clinicRows.map((c) => c.name).join(", ") || (sp.offers_online ? t("Online only", "Online lang") : "—")}</dd></div>
            <div><dt className="text-muted">{t("Credentials", "Credentials")}</dt><dd>{credList.length}</dd></div>
          </dl>
          <ul className="space-y-2 text-sm">
            {([
              [!!sp.full_name && !!sp.category_id, t("Basic information", "Pangunahing impormasyon"), 1],
              [(sp.languages ?? []).length > 0, t("Professional details", "Detalye ng propesyon"), 2],
              [hasPractice, t("A clinic, or online consultations", "Clinic, o online na konsultasyon"), 3],
              [hasPrimary, t("Primary licence added", "Naidagdag ang pangunahing licence"), 4],
            ] as const).map(([ok, label, n]) => (
              <li key={label} className="flex items-center gap-2">
                <span aria-hidden className={cn("flex h-6 w-6 items-center justify-center rounded-full text-xs", ok ? "bg-sage text-green-800" : "bg-amber-100 text-amber-900")}>{ok ? "✓" : "!"}</span>
                {ok ? label : <Link className="link" href={href(n)}>{label}</Link>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{t("By submitting, you confirm the information is accurate and that you hold the licences you listed. Our team checks your credentials before your listing is shown to parents. We may ask for more information.", "Sa pagpasa, kinukumpirma mong tama ang impormasyon at hawak mo ang mga licence na inilista mo. Susuriin ng team namin ang credentials bago ipakita sa magulang. Maaari kaming humingi ng dagdag na impormasyon.")}</p>
          <div className="flex flex-wrap gap-2">
            <SubmitListingButton lang={lang} specialistId={sp.id} ready={hasPrimary && hasPractice} />
            <Link href="/pro" className="btn-ghost">{t("Save draft and exit", "I-save ang draft at lumabas")}</Link>
          </div>
        </div>
      )}

      {step > 1 && step < 5 && <p className="mt-4 text-center text-sm"><Link href="/pro" className="link">{t("Save draft and exit", "I-save ang draft at lumabas")}</Link></p>}
    </div>
  );
}

/** A new professional's first step starts from what they gave at sign-up (they can change all of it). */
function prefill(meta: Record<string, unknown> | undefined, email: string | null, categoryIds: string[]): ListingValues | null {
  const m = meta ?? {};
  const str = (k: string) => (typeof m[k] === "string" && (m[k] as string).trim() ? (m[k] as string).trim() : null);
  if (m.account_type !== "professional") return null;
  const category = str("category");
  return {
    category_id: category && categoryIds.includes(category) ? category : "", full_name: str("display_name") ?? "", credentials_suffix: null, professional_title: null,
    bio: null, scope_of_practice: null, training: null, years_experience: null, autism_experience: null, focus_areas: [],
    languages: str("language") === "fil" ? ["fil", "en"] : ["en", "fil"], offers_in_person: true, offers_online: false, contact_phone: str("phone"),
    contact_email: email, website: null, booking_method: null, booking_url: null, booking_notes: null,
    fee_min: null, fee_max: null, fee_notes: null, payment_options: [], accepts_app_requests: true, accepts_record_sharing: true,
  };
}
