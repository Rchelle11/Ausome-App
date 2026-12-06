"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button, ConfirmButton, Modal, useToast } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  credentialDocumentUrl, deleteClinic, deleteCredential, deleteHours, deleteService, openSharedDocument, respondToRequest,
  saveClinic, saveCredential, saveHours, saveListing, saveService, setListingPhoto, setRegistrationStep, submitListing,
} from "@/lib/actions/specialists";
import { CREDENTIAL_TYPES, FOCUS_AREAS, LANGUAGES, PAYMENTS, REGIONS, SERVICES, SERVICES_FOR_ROLE, WEEKDAYS } from "@/lib/specialists/text";

type R = { ok: true } | { ok: false; error: string };

function useAction() {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<R>, success?: string, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) { toast(r.error, "error"); return; }
      if (success) toast(success);
      after?.();
      router.refresh();
    });
  return { pending, run };
}

const val = (f: FormData, k: string) => String(f.get(k) ?? "");
const num = (f: FormData, k: string) => (val(f, k) === "" ? null : Number(val(f, k)));
const Err = ({ e }: { e: string | null }) => (e ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{e}</p> : null);

function Toggles({ name, options, value, onChange }: { name: string; options: { key: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={name}>
      {options.map((o) => {
        const on = value.includes(o.key);
        return <button key={o.key} type="button" className="chip" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.key) : [...value, o.key])}>{o.label}</button>;
      })}
    </div>
  );
}

async function uploadTo(bucket: string, folder: string, file: File, max: number) {
  if (file.size > max) throw new Error(`File is larger than ${Math.round(max / 1048576)} MB`);
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  const path = `${folder}/${crypto.randomUUID()}-${safe}`;
  const { error } = await createClient().storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

// ---------------------------------------------------------------------------
// Listing profile
// ---------------------------------------------------------------------------
export type ListingValues = {
  category_id: string; full_name: string; credentials_suffix: string | null; professional_title: string | null; bio: string | null; scope_of_practice: string | null; training: string | null; years_experience: number | null;
  autism_experience: string | null; focus_areas: string[]; languages: string[]; offers_in_person: boolean; offers_online: boolean;
  contact_phone: string | null; contact_email: string | null; website: string | null; booking_method: string | null; booking_url: string | null;
  booking_notes: string | null; fee_min: number | null; fee_max: number | null; fee_notes: string | null; payment_options: string[];
  accepts_app_requests: boolean; accepts_record_sharing: boolean;
};

export type ListingSection = "identity" | "practice" | "contact" | "fees";

/**
 * The listing form. `sections` limits what is shown (the registration wizard shows a few at a time);
 * hidden sections stay in the form so their saved values are submitted unchanged.
 */
export function ListingForm({ lang, categories, initial, verified, sections, step, next, submitLabel }: {
  lang: Lang; categories: { id: string; label: string }[]; initial: ListingValues | null; verified: boolean;
  sections?: ListingSection[]; step?: number; next?: string; submitLabel?: string;
}) {
  const show = (k: ListingSection) => !sections || sections.includes(k);
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<string[]>(initial?.focus_areas ?? []);
  const [langs, setLangs] = useState<string[]>(initial?.languages ?? ["en", "fil"]);
  const [pay, setPay] = useState<string[]>(initial?.payment_options ?? []);
  const v = initial;
  return (
    <form className="space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setError(null);
      const r = await saveListing({
        category_id: val(f, "category_id"), full_name: val(f, "full_name"), credentials_suffix: val(f, "credentials_suffix"), professional_title: val(f, "professional_title"),
        bio: val(f, "bio"), scope_of_practice: val(f, "scope_of_practice"), training: val(f, "training"), years_experience: num(f, "years_experience"), autism_experience: val(f, "autism_experience"),
        focus_areas: focus as never, languages: langs as never, offers_in_person: f.get("offers_in_person") === "on", offers_online: f.get("offers_online") === "on",
        contact_phone: val(f, "contact_phone"), contact_email: val(f, "contact_email"), website: val(f, "website"),
        booking_method: (val(f, "booking_method") || null) as never, booking_url: val(f, "booking_url"), booking_notes: val(f, "booking_notes"),
        fee_min: num(f, "fee_min"), fee_max: num(f, "fee_max"), fee_notes: val(f, "fee_notes"), payment_options: pay as never,
        accepts_app_requests: f.get("accepts_app_requests") === "on", accepts_record_sharing: f.get("accepts_record_sharing") === "on",
      });
      if (!r.ok) { setBusy(false); setError(r.error); return; }
      if (step) await setRegistrationStep(step + 1);
      setBusy(false);
      toast(t("Saved", "Na-save"));
      if (next) router.push(next); else router.refresh();
    }}>
      {verified && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("Changing your name, profession or credentials suffix takes the listing back to review. Changing fees or payment options clears their verified mark.", "Kapag binago ang pangalan, propesyon o credentials suffix, babalik sa review ang listing. Kapag binago ang bayad o payment options, mawawala ang verified mark nito.")}</p>}
      <fieldset className={cn("grid gap-3 sm:grid-cols-2", !show("identity") && "hidden")}>
        <legend className="h2 mb-2">{t("Identity", "Pagkakakilanlan")}</legend>
        <div className="sm:col-span-2"><label className="label" htmlFor="l-cat">{t("Profession", "Propesyon")}</label>
          <select id="l-cat" name="category_id" className="input" required defaultValue={v?.category_id ?? ""}>
            <option value="" disabled>{t("Choose…", "Pumili…")}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select></div>
        <div><label className="label" htmlFor="l-name">{t("Full name as on your licence", "Buong pangalan ayon sa licence")}</label><input id="l-name" name="full_name" className="input" required minLength={3} maxLength={120} defaultValue={v?.full_name ?? ""} /></div>
        <div><label className="label" htmlFor="l-suf">{t("Credentials (e.g. MD, FPPS)", "Credentials (hal. MD, FPPS)")}</label><input id="l-suf" name="credentials_suffix" className="input" maxLength={60} defaultValue={v?.credentials_suffix ?? ""} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="l-title">{t("Professional title (e.g. Developmental Pediatrician, Licensed Speech Therapist)", "Professional title (hal. Developmental Pediatrician, Licensed Speech Therapist)")}</label><input id="l-title" name="professional_title" className="input" maxLength={80} defaultValue={v?.professional_title ?? ""} /></div>
      </fieldset>

      <fieldset className={cn("space-y-3", !show("practice") && "hidden")}>
        <legend className="h2 mb-2">{t("About your practice", "Tungkol sa praktis")}</legend>
        <div><label className="label" htmlFor="l-bio">{t("Short bio", "Maikling bio")}</label><textarea id="l-bio" name="bio" className="input min-h-24" maxLength={2000} defaultValue={v?.bio ?? ""} /></div>
        <div><label className="label" htmlFor="l-scope">{t("Scope of practice", "Saklaw ng praktis")}</label><textarea id="l-scope" name="scope_of_practice" className="input min-h-20" maxLength={2000} defaultValue={v?.scope_of_practice ?? ""} /></div>
        <div><label className="label" htmlFor="l-years">{t("Years of experience", "Ilang taon nang nagpa-practice")}</label><input id="l-years" name="years_experience" type="number" inputMode="numeric" min={0} max={70} className="input max-w-32" defaultValue={v?.years_experience ?? ""} /></div>
        <div><label className="label" htmlFor="l-train">{t("Qualifications and training", "Qualifications at training")}</label><textarea id="l-train" name="training" className="input min-h-20" maxLength={2000} defaultValue={v?.training ?? ""} /></div>
        <div><label className="label" htmlFor="l-exp">{t("Experience with autistic children", "Karanasan sa mga batang autistic")}</label><textarea id="l-exp" name="autism_experience" className="input min-h-20" maxLength={2000} defaultValue={v?.autism_experience ?? ""} /></div>
        <div><p className="label">{t("Focus areas", "Mga focus area")}</p><Toggles name="focus" options={FOCUS_AREAS.map((c) => ({ key: c.key, label: c.label[lang] }))} value={focus} onChange={setFocus} /></div>
        <div><p className="label">{t("Languages", "Mga wika")}</p><Toggles name="languages" options={LANGUAGES.map((l) => ({ key: l.code, label: l.label }))} value={langs} onChange={setLangs} /></div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="offers_in_person" defaultChecked={v?.offers_in_person ?? true} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{t("In-person consultations", "Personal na konsultasyon")}</label>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="offers_online" defaultChecked={v?.offers_online ?? false} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{t("Online consultations", "Online na konsultasyon")}</label>
        </div>
      </fieldset>

      <fieldset className={cn("grid gap-3 sm:grid-cols-2", !show("contact") && "hidden")}>
        <legend className="h2 mb-2">{t("Contact & booking", "Contact at booking")}</legend>
        <div><label className="label" htmlFor="l-ph">{t("Clinic phone", "Telepono ng clinic")}</label><input id="l-ph" name="contact_phone" type="tel" className="input" maxLength={40} defaultValue={v?.contact_phone ?? ""} /></div>
        <div><label className="label" htmlFor="l-em">{t("Clinic email", "Email ng clinic")}</label><input id="l-em" name="contact_email" type="email" className="input" maxLength={160} defaultValue={v?.contact_email ?? ""} /></div>
        <div><label className="label" htmlFor="l-web">Website (https://)</label><input id="l-web" name="website" type="url" className="input" maxLength={300} defaultValue={v?.website ?? ""} /></div>
        <div><label className="label" htmlFor="l-bm">{t("How parents book", "Paano mag-book ang magulang")}</label>
          <select id="l-bm" name="booking_method" className="input" defaultValue={v?.booking_method ?? ""}>
            <option value="">{t("Not set", "Hindi nakatakda")}</option>
            <option value="phone">{t("Phone", "Telepono")}</option><option value="email">Email</option><option value="website">{t("Website / booking page", "Website / booking page")}</option>
            <option value="clinic_secretary">{t("Clinic secretary", "Secretary ng clinic")}</option><option value="walk_in">Walk-in</option><option value="in_app">{t("Requests in LittleSteps", "Request sa LittleSteps")}</option>
          </select></div>
        <div><label className="label" htmlFor="l-bu">{t("Booking page link (https://)", "Link ng booking page (https://)")}</label><input id="l-bu" name="booking_url" type="url" className="input" maxLength={300} defaultValue={v?.booking_url ?? ""} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="l-bn">{t("Booking notes", "Tala sa booking")}</label><textarea id="l-bn" name="booking_notes" className="input min-h-16" maxLength={500} defaultValue={v?.booking_notes ?? ""} /></div>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="accepts_app_requests" defaultChecked={v?.accepts_app_requests ?? false} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{t("Accept appointment requests in LittleSteps (you confirm each one)", "Tumanggap ng appointment request sa LittleSteps (ikaw ang magkukumpirma)")}</label>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="accepts_record_sharing" defaultChecked={v?.accepts_record_sharing ?? false} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{t("Accept records that parents choose to share with me", "Tumanggap ng mga record na pinili ng magulang na ibahagi")}</label>
      </fieldset>

      <fieldset className={cn("grid gap-3 sm:grid-cols-3", !show("fees") && "hidden")}>
        <legend className="h2 mb-1">{t("Fees", "Bayad")}</legend>
        <p className="text-xs text-muted sm:col-span-3">{t("Shown to parents only after our team checks them with your clinic.", "Ipapakita lang sa magulang kapag nasuri na ng team namin sa clinic mo.")}</p>
        <div><label className="label" htmlFor="l-fmin">{t("Consultation fee from (₱)", "Bayad mula (₱)")}</label><input id="l-fmin" name="fee_min" type="number" min={0} step={1} className="input" defaultValue={v?.fee_min ?? ""} /></div>
        <div><label className="label" htmlFor="l-fmax">{t("to (₱)", "hanggang (₱)")}</label><input id="l-fmax" name="fee_max" type="number" min={0} step={1} className="input" defaultValue={v?.fee_max ?? ""} /></div>
        <div><label className="label" htmlFor="l-fn">{t("Fee notes", "Tala sa bayad")}</label><input id="l-fn" name="fee_notes" className="input" maxLength={300} defaultValue={v?.fee_notes ?? ""} /></div>
        <div className="sm:col-span-3"><p className="label">{t("Payment options", "Paraan ng bayad")}</p><Toggles name="payment" options={Object.entries(PAYMENTS).map(([k, l]) => ({ key: k, label: l }))} value={pay} onChange={setPay} /></div>
      </fieldset>
      <Err e={error} />
      <Button type="submit" loading={busy}>{submitLabel ?? t("Save profile", "I-save ang profile")}</Button>
    </form>
  );
}

export function PhotoUpload({ lang, specialistId, hasPhoto }: { lang: Lang; specialistId: string; hasPhoto: boolean }) {
  const fil = lang === "fil";
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <label className={cn("btn-secondary cursor-pointer", busy && "opacity-60")}>
        <Upload className="h-4 w-4" aria-hidden />{busy ? (fil ? "Ina-upload…" : "Uploading…") : hasPhoto ? (fil ? "Palitan ang litrato" : "Change photo") : (fil ? "Mag-upload ng litrato" : "Upload photo")}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={async (e) => {
          const file = e.target.files?.[0]; if (!file) return;
          setBusy(true);
          try {
            const path = await uploadTo("specialist-photos", specialistId, file, 5 * 1048576);
            const r = await setListingPhoto(specialistId, path);
            if (!r.ok) throw new Error(r.error);
            toast(fil ? "Na-update ang litrato" : "Photo updated"); router.refresh();
          } catch (err) { toast(err instanceof Error ? err.message : "Upload failed", "error"); }
          finally { setBusy(false); e.target.value = ""; }
        }} />
      </label>
      {hasPhoto && <Button variant="ghost" onClick={async () => { const r = await setListingPhoto(specialistId, null); if (r.ok) router.refresh(); }}>{fil ? "Alisin" : "Remove"}</Button>}
    </div>
  );
}

/** "Continue" in the registration wizard for steps that save as you go. Records progress, then moves on. */
export function StepContinue({ lang, step, next }: { lang: Lang; step: number; next: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button loading={busy} onClick={async () => { setBusy(true); await setRegistrationStep(step + 1); router.push(next); }}>
      {lang === "fil" ? "Magpatuloy" : "Continue"}
    </Button>
  );
}

export function SubmitListingButton({ lang, specialistId, ready }: { lang: Lang; specialistId: string; ready: boolean }) {
  const fil = lang === "fil";
  const { pending, run } = useAction();
  return (
    <Button disabled={!ready} loading={pending} onClick={() => run(() => submitListing(specialistId), fil ? "Naipasa para sa verification" : "Submitted for verification")}>
      {fil ? "Ipasa para sa verification" : "Submit for verification"}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Credentials
// ---------------------------------------------------------------------------
export type CredentialRow = {
  id: string; credential_type: string; title: string; issuing_body: string; credential_number: string | null; issued_on: string | null;
  expires_on: string | null; document_path: string | null; is_primary: boolean; status: string; review_notes: string | null;
};

export function CredentialEditor({ lang, specialistId, existing, onDone }: { lang: Lang; specialistId: string; existing?: CredentialRow; onDone: () => void }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<string | null>(existing?.document_path ?? null);
  const [uploading, setUploading] = useState(false);
  const c = existing;
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setError(null);
      const r = await saveCredential({
        specialist_id: specialistId, credential_type: val(f, "credential_type") as never, title: val(f, "title"), issuing_body: val(f, "issuing_body"),
        credential_number: val(f, "credential_number"), issued_on: val(f, "issued_on"), expires_on: val(f, "expires_on"),
        is_primary: f.get("is_primary") === "on", document_path: doc,
      }, c?.id);
      setBusy(false);
      if (!r.ok) { setError(r.error); return; }
      toast(t("Credential saved", "Na-save ang credential")); onDone(); router.refresh();
    }}>
      <div><label className="label" htmlFor="cr-type">{t("Type", "Uri")}</label>
        <select id="cr-type" name="credential_type" className="input" defaultValue={c?.credential_type ?? "prc_license"}>
          {Object.entries(CREDENTIAL_TYPES).map(([k, l]) => <option key={k} value={k}>{l[lang]}</option>)}
        </select></div>
      <div><label className="label" htmlFor="cr-title">{t("Title (e.g. Physician licence, Diplomate in Developmental Pediatrics)", "Titulo (hal. Physician licence)")}</label><input id="cr-title" name="title" className="input" required minLength={3} maxLength={160} defaultValue={c?.title ?? ""} /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="cr-body">{t("Issued by", "Nag-isyu")}</label><input id="cr-body" name="issuing_body" className="input" required maxLength={160} defaultValue={c?.issuing_body ?? ""} placeholder="PRC" /></div>
        <div><label className="label" htmlFor="cr-no">{t("Number", "Numero")}</label><input id="cr-no" name="credential_number" className="input" maxLength={60} defaultValue={c?.credential_number ?? ""} /></div>
        <div><label className="label" htmlFor="cr-iss">{t("Issued on", "Petsa ng isyu")}</label><input id="cr-iss" name="issued_on" type="date" className="input" defaultValue={c?.issued_on ?? ""} /></div>
        <div><label className="label" htmlFor="cr-exp">{t("Valid until", "Valid hanggang")}</label><input id="cr-exp" name="expires_on" type="date" className="input" defaultValue={c?.expires_on ?? ""} /></div>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="is_primary" defaultChecked={c?.is_primary ?? false} className="h-4 w-4 accent-[var(--color-lavender-strong)]" />{t("This is my primary licence (needed to be listed)", "Ito ang pangunahing licence ko (kailangan para mailista)")}</label>
      <div>
        <p className="label">{t("Supporting document (private)", "Dokumento (pribado)")}</p>
        <label className={cn("flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line px-4 py-4 text-sm text-muted hover:border-lavender", uploading && "opacity-60")}>
          <Upload className="h-4 w-4" aria-hidden />{uploading ? t("Uploading…", "Ina-upload…") : doc ? t("Document attached — replace", "May dokumento — palitan") : t("Upload PDF or photo (max 10 MB)", "Mag-upload ng PDF o litrato (max 10 MB)")}
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={async (e) => {
            const file = e.target.files?.[0]; if (!file) return;
            setUploading(true);
            try { setDoc(await uploadTo("specialist-credentials", specialistId, file, 10 * 1048576)); } catch (err) { setError(err instanceof Error ? err.message : "Upload failed"); }
            finally { setUploading(false); e.target.value = ""; }
          }} />
        </label>
        <p className="mt-1 text-xs text-muted">{t("Only you and the LittleSteps verification team can open it. Parents never see documents.", "Ikaw at ang verification team lang ang makakabukas. Hindi ito nakikita ng mga magulang.")}</p>
      </div>
      {c && c.status === "verified" && <p className="text-xs text-amber-800">{t("Editing the title, number, issuer or dates sends it back for review.", "Kapag binago ang detalye, babalik ito sa review.")}</p>}
      <Err e={error} />
      <Button type="submit" loading={busy}>{t("Save credential", "I-save")}</Button>
    </form>
  );
}

export function CredentialItemActions({ lang, row, specialistId }: { lang: Lang; row: CredentialRow; specialistId: string }) {
  const fil = lang === "fil";
  const [open, setOpen] = useState(false);
  const { run } = useAction();
  return (
    <div className="flex flex-wrap gap-2">
      {row.document_path && <Button variant="ghost" onClick={async () => { const u = await credentialDocumentUrl(row.document_path!); if (u) window.open(u, "_blank", "noopener"); }}>{fil ? "Buksan ang dokumento" : "Open document"}</Button>}
      <Button variant="tertiary" onClick={() => setOpen(true)}>{fil ? "I-edit" : "Edit"}</Button>
      {row.status !== "verified" && <ConfirmButton className="btn-ghost text-red-700" message={fil ? "Burahin ang credential na ito?" : "Delete this credential?"} onConfirm={() => run(() => deleteCredential(row.id), fil ? "Nabura" : "Deleted")}>{fil ? "Burahin" : "Delete"}</ConfirmButton>}
      <Modal open={open} onClose={() => setOpen(false)} title={fil ? "I-edit ang credential" : "Edit credential"}>
        <CredentialEditor lang={lang} specialistId={specialistId} existing={row} onDone={() => setOpen(false)} />
      </Modal>
    </div>
  );
}

export function AddButton({ lang, label, title, children }: { lang: Lang; label: string; title: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  void lang;
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} wide>{children(() => setOpen(false))}</Modal>
    </>
  );
}

export function NewCredential({ lang, specialistId }: { lang: Lang; specialistId: string }) {
  const fil = lang === "fil";
  return <AddButton lang={lang} label={fil ? "➕ Magdagdag ng credential" : "➕ Add credential"} title={fil ? "Bagong credential" : "New credential"}>{(close) => <CredentialEditor lang={lang} specialistId={specialistId} onDone={close} />}</AddButton>;
}

// ---------------------------------------------------------------------------
// Clinics, services, hours
// ---------------------------------------------------------------------------
export type ClinicRow = {
  id: string; name: string; kind: string; role: string | null; phone: string | null; email: string | null; website: string | null; schedule_notes: string | null; verified_at: string | null;
  loc: { address_line: string; barangay: string | null; city: string; province: string | null; region: string; postal_code: string | null; latitude: number | null; longitude: number | null; maps_url: string | null } | null;
};

export function ClinicEditor({ lang, specialistId, existing, onDone }: { lang: Lang; specialistId: string; existing?: ClinicRow; onDone: () => void }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = existing; const l = c?.loc;
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true); setError(null);
      const r = await saveClinic({
        specialist_id: specialistId, name: val(f, "name"), kind: val(f, "kind") as never, role: val(f, "role"), phone: val(f, "phone"), email: val(f, "email"),
        website: val(f, "website"), schedule_notes: val(f, "schedule_notes"), address_line: val(f, "address_line"), barangay: val(f, "barangay"), city: val(f, "city"),
        province: val(f, "province"), region: val(f, "region") as never, postal_code: val(f, "postal_code"), latitude: num(f, "latitude"), longitude: num(f, "longitude"), maps_url: val(f, "maps_url"),
      }, c?.id);
      setBusy(false);
      if (!r.ok) { setError(r.error); return; }
      toast(t("Clinic saved", "Na-save ang clinic")); onDone(); router.refresh();
    }}>
      <div className="sm:col-span-2"><label className="label" htmlFor="k-name">{t("Clinic or hospital name", "Pangalan ng clinic o ospital")}</label><input id="k-name" name="name" className="input" required maxLength={160} defaultValue={c?.name ?? ""} /></div>
      <div><label className="label" htmlFor="k-kind">{t("Type", "Uri")}</label>
        <select id="k-kind" name="kind" className="input" defaultValue={c?.kind ?? "clinic"}>
          <option value="clinic">Clinic</option><option value="hospital">{t("Hospital", "Ospital")}</option><option value="therapy_center">Therapy center</option>
          <option value="school">{t("School", "Paaralan")}</option><option value="online_practice">{t("Online practice", "Online na praktis")}</option><option value="other">{t("Other", "Iba pa")}</option>
        </select></div>
      <div><label className="label" htmlFor="k-role">{t("Your role (e.g. visiting consultant)", "Papel mo (hal. visiting consultant)")}</label><input id="k-role" name="role" className="input" maxLength={120} defaultValue={c?.role ?? ""} /></div>
      <div><label className="label" htmlFor="k-ph">{t("Phone", "Telepono")}</label><input id="k-ph" name="phone" type="tel" className="input" maxLength={40} defaultValue={c?.phone ?? ""} /></div>
      <div><label className="label" htmlFor="k-em">Email</label><input id="k-em" name="email" type="email" className="input" maxLength={160} defaultValue={c?.email ?? ""} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="k-web">Website (https://)</label><input id="k-web" name="website" type="url" className="input" maxLength={300} defaultValue={c?.website ?? ""} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="k-addr">{t("Street address, building, room", "Address, gusali, kuwarto")}</label><input id="k-addr" name="address_line" className="input" required maxLength={200} defaultValue={l?.address_line ?? ""} /></div>
      <div><label className="label" htmlFor="k-brgy">Barangay</label><input id="k-brgy" name="barangay" className="input" maxLength={100} defaultValue={l?.barangay ?? ""} /></div>
      <div><label className="label" htmlFor="k-city">{t("City / municipality", "Lungsod / bayan")}</label><input id="k-city" name="city" className="input" required maxLength={100} defaultValue={l?.city ?? ""} /></div>
      <div><label className="label" htmlFor="k-prov">{t("Province", "Probinsya")}</label><input id="k-prov" name="province" className="input" maxLength={100} defaultValue={l?.province ?? ""} /></div>
      <div><label className="label" htmlFor="k-reg">{t("Region", "Rehiyon")}</label>
        <select id="k-reg" name="region" className="input" required defaultValue={l?.region ?? ""}>
          <option value="" disabled>{t("Choose…", "Pumili…")}</option>
          {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </select></div>
      <div><label className="label" htmlFor="k-zip">{t("Postal code", "Postal code")}</label><input id="k-zip" name="postal_code" inputMode="numeric" pattern="\d{4}" className="input" defaultValue={l?.postal_code ?? ""} /></div>
      <div><label className="label" htmlFor="k-map">{t("Map link (https://)", "Link ng mapa (https://)")}</label><input id="k-map" name="maps_url" type="url" className="input" maxLength={300} defaultValue={l?.maps_url ?? ""} /></div>
      <div><label className="label" htmlFor="k-lat">{t("Latitude (for “near me”)", "Latitude (para sa “malapit sa akin”)")}</label><input id="k-lat" name="latitude" type="number" step="0.00001" min={4} max={22} className="input" defaultValue={l?.latitude ?? ""} /></div>
      <div><label className="label" htmlFor="k-lng">{t("Longitude", "Longitude")}</label><input id="k-lng" name="longitude" type="number" step="0.00001" min={114} max={128} className="input" defaultValue={l?.longitude ?? ""} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="k-sn">{t("Schedule notes", "Tala sa schedule")}</label><textarea id="k-sn" name="schedule_notes" className="input min-h-16" maxLength={500} defaultValue={c?.schedule_notes ?? ""} /></div>
      <div className="sm:col-span-2"><Err e={error} /></div>
      <div className="sm:col-span-2"><Button type="submit" loading={busy}>{t("Save clinic", "I-save ang clinic")}</Button></div>
    </form>
  );
}

export function ClinicActions({ lang, row, specialistId }: { lang: Lang; row: ClinicRow; specialistId: string }) {
  const fil = lang === "fil";
  const [open, setOpen] = useState(false);
  const { run } = useAction();
  return (
    <div className="flex gap-2">
      <Button variant="tertiary" onClick={() => setOpen(true)}>{fil ? "I-edit" : "Edit"}</Button>
      <ConfirmButton className="btn-ghost text-red-700" message={fil ? "Burahin ang clinic na ito at ang oras nito?" : "Delete this clinic and its hours?"} onConfirm={() => run(() => deleteClinic(row.id), fil ? "Nabura" : "Deleted")}>{fil ? "Burahin" : "Delete"}</ConfirmButton>
      <Modal open={open} onClose={() => setOpen(false)} title={fil ? "I-edit ang clinic" : "Edit clinic"} wide><ClinicEditor lang={lang} specialistId={specialistId} existing={row} onDone={() => setOpen(false)} /></Modal>
    </div>
  );
}

export function NewClinic({ lang, specialistId }: { lang: Lang; specialistId: string }) {
  const fil = lang === "fil";
  return <AddButton lang={lang} label={fil ? "➕ Magdagdag ng clinic" : "➕ Add clinic"} title={fil ? "Bagong clinic" : "New clinic"}>{(close) => <ClinicEditor lang={lang} specialistId={specialistId} onDone={close} />}</AddButton>;
}

export function ServiceForm({ lang, specialistId, role }: { lang: Lang; specialistId: string; role: string }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { pending, run } = useAction();
  const allowed = SERVICES_FOR_ROLE[role] ?? ["consultation", "other"];
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget); const form = e.currentTarget;
      run(() => saveService({ specialist_id: specialistId, service: val(f, "service") as never, description: val(f, "description"), mode: val(f, "mode") as never,
        duration_min: num(f, "duration_min"), fee_min: num(f, "fee_min"), fee_max: num(f, "fee_max") }), t("Service added", "Naidagdag ang serbisyo"), () => form.reset());
    }}>
      <div><label className="label" htmlFor="s-svc">{t("Service", "Serbisyo")}</label>
        <select id="s-svc" name="service" className="input">{allowed.map((k) => <option key={k} value={k}>{SERVICES[k][lang]}</option>)}</select></div>
      <div><label className="label" htmlFor="s-mode">{t("Format", "Paraan")}</label>
        <select id="s-mode" name="mode" className="input"><option value="in_person">{t("In person", "Personal")}</option><option value="online">Online</option><option value="both">{t("Both", "Pareho")}</option></select></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="s-desc">{t("Description", "Paglalarawan")}</label><input id="s-desc" name="description" className="input" maxLength={500} /></div>
      <div><label className="label" htmlFor="s-dur">{t("Duration (minutes)", "Tagal (minuto)")}</label><input id="s-dur" name="duration_min" type="number" min={10} max={600} className="input" /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label" htmlFor="s-fmin">{t("Fee from ₱", "Bayad mula ₱")}</label><input id="s-fmin" name="fee_min" type="number" min={0} className="input" /></div>
        <div><label className="label" htmlFor="s-fmax">{t("to ₱", "hanggang ₱")}</label><input id="s-fmax" name="fee_max" type="number" min={0} className="input" /></div>
      </div>
      <div className="sm:col-span-2"><Button type="submit" loading={pending}>{t("Add service", "Idagdag")}</Button></div>
    </form>
  );
}

export function DeleteService({ lang, id }: { lang: Lang; id: string }) {
  const { run } = useAction();
  return <ConfirmButton className="btn-ghost min-h-9 text-red-700" message={lang === "fil" ? "Burahin ang serbisyong ito?" : "Delete this service?"} onConfirm={() => run(() => deleteService(id))}>{lang === "fil" ? "Burahin" : "Delete"}</ConfirmButton>;
}

export function HoursForm({ lang, specialistId, clinics }: { lang: Lang; specialistId: string; clinics: { id: string; name: string }[] }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { pending, run } = useAction();
  return (
    <form className="grid gap-3 sm:grid-cols-6" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      run(() => saveHours({ specialist_id: specialistId, clinic_id: val(f, "clinic_id") || null, weekday: Number(val(f, "weekday")), start_time: val(f, "start_time"),
        end_time: val(f, "end_time"), mode: val(f, "mode") as never, notes: val(f, "notes") }), t("Hours added", "Naidagdag ang oras"));
    }}>
      <div className="sm:col-span-2"><label className="label" htmlFor="h-cl">Clinic</label>
        <select id="h-cl" name="clinic_id" className="input"><option value="">{t("Online / not clinic-specific", "Online / hindi partikular na clinic")}</option>{clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <div><label className="label" htmlFor="h-day">{t("Day", "Araw")}</label><select id="h-day" name="weekday" className="input" defaultValue="1">{WEEKDAYS.map((d, i) => <option key={i} value={i}>{d[lang]}</option>)}</select></div>
      <div><label className="label" htmlFor="h-s">{t("From", "Mula")}</label><input id="h-s" name="start_time" type="time" required className="input" defaultValue="09:00" /></div>
      <div><label className="label" htmlFor="h-e">{t("To", "Hanggang")}</label><input id="h-e" name="end_time" type="time" required className="input" defaultValue="12:00" /></div>
      <div><label className="label" htmlFor="h-m">{t("Format", "Paraan")}</label><select id="h-m" name="mode" className="input"><option value="in_person">{t("In person", "Personal")}</option><option value="online">Online</option></select></div>
      <div className="sm:col-span-4"><label className="label" htmlFor="h-n">{t("Note (e.g. by appointment)", "Tala (hal. by appointment)")}</label><input id="h-n" name="notes" className="input" maxLength={200} /></div>
      <div className="self-end sm:col-span-2"><Button type="submit" loading={pending} className="w-full">{t("Add hours", "Idagdag")}</Button></div>
    </form>
  );
}

export function DeleteHours({ lang, id }: { lang: Lang; id: string }) {
  const { run } = useAction();
  return <ConfirmButton className="btn-ghost min-h-9 text-red-700" message={lang === "fil" ? "Burahin?" : "Delete these hours?"} onConfirm={() => run(() => deleteHours(id))}>{lang === "fil" ? "Burahin" : "Delete"}</ConfirmButton>;
}

// ---------------------------------------------------------------------------
// Requests and referrals
// ---------------------------------------------------------------------------
export function RespondForm({ lang, id, status }: { lang: Lang; id: string; status: string }) {
  const fil = lang === "fil";
  const t = (en: string, f: string) => (fil ? f : en);
  const { pending, run } = useAction();
  const [mode, setMode] = useState<"confirm" | "decline" | null>(null);
  if (["cancelled", "declined", "confirmed"].includes(status)) return null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "sent" && <Button variant="ghost" loading={pending && mode === null} onClick={() => run(() => respondToRequest(id, { status: "seen" }), t("Marked as seen", "Minarkahang nakita"))}>{t("Mark as seen", "Markahang nakita")}</Button>}
        <Button variant={mode === "confirm" ? "primary" : "secondary"} onClick={() => setMode("confirm")}>{t("Confirm a time", "Kumpirmahin ang oras")}</Button>
        <Button variant="ghost" className="text-red-700" onClick={() => setMode("decline")}>{t("Decline", "Tanggihan")}</Button>
      </div>
      {mode && (
        <form className="space-y-2 rounded-2xl bg-lavender-soft/60 p-3" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(() => respondToRequest(id, mode === "confirm"
            ? { status: "confirmed", starts_at: val(f, "starts_at"), mode: val(f, "mode") as "online", message: val(f, "message") }
            : { status: "declined", message: val(f, "message") }), mode === "confirm" ? t("Confirmed — the parent is notified", "Kumpirmado — naabisuhan ang magulang") : t("Declined", "Tinanggihan"));
        }}>
          {mode === "confirm" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div><label className="label" htmlFor={`cf-${id}`}>{t("Date and time", "Petsa at oras")}</label><input id={`cf-${id}`} name="starts_at" type="datetime-local" required className="input" /></div>
              <div><label className="label" htmlFor={`cm-${id}`}>{t("Format", "Paraan")}</label><select id={`cm-${id}`} name="mode" className="input"><option value="in_person">{t("In person", "Personal")}</option><option value="online">Online</option></select></div>
            </div>
          )}
          <div><label className="label" htmlFor={`msg-${id}`}>{t("Message to the parent", "Mensahe sa magulang")}</label>
            <textarea id={`msg-${id}`} name="message" className="input min-h-16" maxLength={1000} required={mode === "decline"}
              placeholder={mode === "decline" ? t("e.g. I'm not taking new patients; you may try …", "hal. Hindi ako tumatanggap ng bagong pasyente; subukan ang …") : t("e.g. Please bring previous reports. Clinic is on the 3rd floor.", "hal. Dalhin ang mga dating report.")} /></div>
          <div className="flex gap-2"><Button type="submit" loading={pending}>{t("Send", "Ipadala")}</Button><Button variant="ghost" onClick={() => setMode(null)}>{t("Cancel", "Kanselahin")}</Button></div>
        </form>
      )}
    </div>
  );
}

export function OpenReferral({ lang, documentId, shareId, requestId, name }: { lang: Lang; documentId: string; shareId?: string; requestId?: string; name: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="ghost" loading={busy} onClick={async () => {
      setBusy(true);
      const r = await openSharedDocument({ documentId, shareId, requestId });
      setBusy(false);
      if (!r.ok) { toast(r.error, "error"); return; }
      window.open(r.data!.url, "_blank", "noopener");
    }}>📎 {name}{lang === "fil" ? " (buksan)" : " (open)"}</Button>
  );
}
