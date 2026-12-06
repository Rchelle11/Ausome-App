"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./records";

const uuid = z.string().uuid();
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const https = z.string().trim().max(300).optional().transform((v) => (v ? v : null))
  .refine((v) => v === null || /^https:\/\//i.test(v), "Links must start with https://");

async function ctx() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("parent_profiles").select("language").eq("user_id", user.id).maybeSingle();
  return { supabase, user, fil: data?.language === "fil" };
}
const NOT_SIGNED_IN = { ok: false as const, error: "Please sign in again." };

function friendly(message: string, fil: boolean): string {
  const m: [RegExp, string, string][] = [
    [/PLUS_REQUIRED/, "This is part of LittleSteps Plus. Upgrade to book, message and share records with professionals.", "Kasama ito sa LittleSteps Plus. Mag-upgrade para mag-book, mag-message at magbahagi ng records sa propesyonal."],
    [/SERVICE_NOT_IN_SCOPE/, "This service is outside the scope of this profession, so it can't be listed. Only developmental pediatricians, child neurologists, child psychiatrists and psychologists can list autism or developmental assessment.", "Labas sa saklaw ng propesyong ito ang serbisyong ito kaya hindi ito mailista."],
    [/PRIMARY_CREDENTIAL_REQUIRED/, "Add your primary licence or credential first.", "Idagdag muna ang pangunahing licence o credential."],
    [/PRIMARY_CREDENTIAL_NOT_VERIFIED/, "Verify the primary credential before approving the listing.", "I-verify muna ang pangunahing credential."],
    [/ALREADY_SUBMITTED/, "This profile is already submitted or verified.", "Naipasa o beripikado na ang profile na ito."],
    [/CANNOT_REVIEW_OWN/, "You can't review your own listing.", "Hindi mo puwedeng suriin ang sariling listing."],
    [/NOTES_REQUIRED/, "Please write a short note about how you checked this (at least 5 characters).", "Magsulat ng maikling tala kung paano ito sinuri."],
    [/METHOD_REQUIRED/, "Choose how the credential was verified.", "Piliin kung paano na-verify ang credential."],
    [/CREDENTIAL_EXPIRED/, "This credential has expired and can't be verified.", "Expired na ang credential na ito."],
    [/SPECIALIST_NOT_AVAILABLE/, "This professional is not available in the directory right now.", "Hindi available ngayon ang propesyonal na ito."],
    [/REQUESTS_NOT_ACCEPTED/, "This professional doesn't take requests in the app. Please contact the clinic directly.", "Hindi tumatanggap ng request sa app ang propesyonal na ito. Kontakin ang clinic."],
    [/REQUEST_RATE_LIMIT/, "You've sent many requests today. Please try again tomorrow.", "Marami ka nang naipadalang request ngayon. Subukan bukas."],
    [/REQUEST_CLOSED/, "This request is closed.", "Sarado na ang request na ito."],
    [/CONFIRMED_TIME_REQUIRED/, "Please enter the confirmed date and time.", "Ilagay ang kumpirmadong petsa at oras."],
    [/INVALID_STATUS/, "That change isn't allowed for this request.", "Hindi puwede ang pagbabagong iyan."],
    [/ONLY_OWNER_CAN_SHARE/, "Only the parent who owns this child's profile can share records.", "Ang may-ari lang ng profile ng bata ang puwedeng mag-share."],
    [/SHARING_NOT_AVAILABLE/, "This professional doesn't accept shared records in the app.", "Hindi tumatanggap ng shared records ang propesyonal na ito."],
    [/INVALID_EXPIRY/, "Choose an end date within the next 12 months.", "Pumili ng petsa sa loob ng 12 buwan."],
    [/SHARE_NOT_ACTIVE/, "This share has ended or was revoked.", "Natapos o binawi na ang share na ito."],
    [/RECORD_TYPE_NOT_SHARED/, "The parent didn't share this record type.", "Hindi ito ibinahagi ng magulang."],
    [/INVALID_DOCUMENT/, "That file can't be used.", "Hindi magagamit ang file na iyan."],
    [/row-level security|Forbidden|permission denied/i, "You don't have permission to do this.", "Wala kang pahintulot para dito."],
    [/duplicate key/, "Already saved.", "Naka-save na."],
  ];
  for (const [re, e, f] of m) if (re.test(message)) return fil ? f : e;
  return message;
}

function firstIssue(e: z.ZodError) {
  const i = e.issues[0];
  return `${i.path.join(".") ? i.path.join(".") + ": " : ""}${i.message}`;
}

const done = (...paths: string[]) => {
  revalidatePath("/specialists", "layout");
  revalidatePath("/pro", "layout");
  for (const p of paths) revalidatePath(p);
};

// ---------------------------------------------------------------------------
// Parents: favourites
// ---------------------------------------------------------------------------
export async function toggleFavorite(specialistId: string, save: boolean): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (!uuid.safeParse(specialistId).success) return { ok: false, error: "Invalid id" };
  const q = save
    ? c.supabase.from("specialist_favorites").insert({ user_id: c.user.id, specialist_id: specialistId })
    : c.supabase.from("specialist_favorites").delete().eq("user_id", c.user.id).eq("specialist_id", specialistId);
  const { error } = await q;
  if (error && !/duplicate key/.test(error.message)) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function updateFavoriteNote(specialistId: string, note: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("specialist_favorites").update({ note: note.trim().slice(0, 300) || null })
    .eq("user_id", c.user.id).eq("specialist_id", specialistId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Parents: appointment requests
// ---------------------------------------------------------------------------
const requestSchema = z.object({
  specialist_id: uuid,
  child_id: uuid,
  channel: z.enum(["in_app", "external"]),
  child_label: z.string().trim().min(1, "Add a first name or nickname").max(40),
  concerns: z.array(z.enum(["autism_assessment", "autism_support", "speech_delay", "developmental_delay", "behavior", "sensory", "feeding"])).max(7),
  reason: z.string().trim().min(3, "Please describe the reason (at least 3 characters)").max(1500),
  preferred_mode: z.enum(["in_person", "online", "either"]),
  preferred_times: opt(300),
  contact_method: z.enum(["phone", "email", "app"]),
  contact_value: opt(120),
  referral_path: z.string().max(400).optional().nullable(),
});

export async function createRequest(input: z.input<typeof requestSchema>): Promise<ActionResult<{ id: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = requestSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { referral_path, ...row } = p.data;
  let referral_document_id: string | null = null;
  if (referral_path) {
    if (!referral_path.startsWith(`${row.child_id}/referral/`)) return { ok: false, error: "Invalid file" };
    const { data } = await c.supabase.from("uploaded_documents").select("id").eq("storage_path", referral_path).maybeSingle();
    referral_document_id = data?.id ?? null;
  }
  const { data, error } = await c.supabase.from("appointment_requests")
    .insert({ ...row, parent_id: c.user.id, referral_document_id }).select("id").single();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done("/specialists/appointments");
  return { ok: true, data: { id: data.id } };
}

export async function cancelRequest(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("appointment_requests").update({ status: "cancelled" }).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(`/specialists/appointments/${id}`);
  return { ok: true };
}

/** External requests: the parent records the date the clinic gave them. */
export async function recordExternalConfirmation(id: string, startsAt: string, mode: "in_person" | "online"): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return { ok: false, error: c.fil ? "Ilagay ang petsa at oras." : "Enter the date and time." };
  const { error } = await c.supabase.from("appointment_requests")
    .update({ status: "confirmed", confirmed_starts_at: d.toISOString(), confirmed_mode: mode }).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(`/specialists/appointments/${id}`);
  return { ok: true };
}

export async function deleteRequest(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("appointment_requests").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

/** Sets a reminder on the appointment and queues an in-app notification for that time. */
export async function setReminder(appointmentId: string, hoursBefore: number): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (![1, 3, 24, 48, 72].includes(hoursBefore)) return { ok: false, error: "Invalid reminder" };
  const { data: a, error: e1 } = await c.supabase.from("appointments").select("id,child_id,title,starts_at,provider").eq("id", appointmentId).single();
  if (e1 || !a) return { ok: false, error: friendly(e1?.message ?? "Not found", c.fil) };
  const due = new Date(new Date(a.starts_at).getTime() - hoursBefore * 3600_000);
  const { error } = await c.supabase.from("appointments").update({ reminder_at: due.toISOString() }).eq("id", appointmentId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  await c.supabase.from("notifications").insert({
    user_id: c.user.id, child_id: a.child_id, kind: "appointment", due_at: due.toISOString(),
    title: c.fil ? `Paalala: ${a.title}` : `Reminder: ${a.title}`,
    body: new Date(a.starts_at).toLocaleString(c.fil ? "fil-PH" : "en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }),
  });
  done();
  return { ok: true };
}

export async function setAppointmentStatus(appointmentId: string, status: "scheduled" | "completed" | "cancelled" | "missed"): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("appointments").update({ status }).eq("id", appointmentId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

const consultSchema = z.object({
  child_id: uuid,
  appointment_id: uuid.optional().nullable(),
  specialist_id: uuid.optional().nullable(),
  professional_name: opt(120),
  consultation_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: opt(5000),
  recommendations: opt(3000),
  follow_up_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal("").transform(() => null)),
  document_path: z.string().max(400).optional().nullable(),
});

export async function saveConsultation(input: z.input<typeof consultSchema>, id?: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = consultSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { document_path, ...row } = p.data;
  let document_id: string | null | undefined;
  if (document_path) {
    if (!document_path.startsWith(`${row.child_id}/`)) return { ok: false, error: "Invalid file" };
    const { data } = await c.supabase.from("uploaded_documents").select("id").eq("storage_path", document_path).maybeSingle();
    document_id = data?.id ?? null;
  }
  const values = { ...row, ...(document_id !== undefined ? { document_id } : {}) };
  const { error } = id
    ? await c.supabase.from("consultation_records").update(values).eq("id", id)
    : await c.supabase.from("consultation_records").insert(values);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  if (!id && row.follow_up_date) {
    await c.supabase.from("notifications").insert({
      user_id: c.user.id, child_id: row.child_id, kind: "appointment", due_at: new Date(`${row.follow_up_date}T09:00:00+08:00`).toISOString(),
      title: c.fil ? "Follow-up na konsultasyon" : "Follow-up consultation due",
      body: row.professional_name ?? null,
    });
  }
  done();
  return { ok: true };
}

export async function toggleFollowUp(id: string, doneFlag: boolean): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("consultation_records").update({ follow_up_done: doneFlag }).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function deleteConsultation(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("consultation_records").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Parents: record sharing
// ---------------------------------------------------------------------------
const RECORD_KEYS = ["profile_summary", "milestones", "speech", "sensory", "feeding", "behavior", "abc", "sleep", "therapy", "reports", "development_guide", "referrals"] as const;
const shareSchema = z.object({
  child_id: uuid,
  specialist_id: uuid,
  child_label: z.string().trim().min(1, "Add a first name or nickname").max(40),
  record_types: z.array(z.enum(RECORD_KEYS)).min(1, "Choose at least one record type"),
  records_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expires_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  message: opt(500),
  consent: z.literal(true, { message: "Please confirm your consent" }),
});

export async function createShare(input: z.input<typeof shareSchema>): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = shareSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { record_types, expires_on, consent: _consent, ...row } = p.data;
  void _consent;
  const { data, error } = await c.supabase.from("child_record_shares").insert({
    ...row, owner_id: c.user.id, expires_at: new Date(`${expires_on}T23:59:59+08:00`).toISOString(),
  }).select("id").single();
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  const { error: e2 } = await c.supabase.from("shared_record_permissions").insert(record_types.map((t) => ({ share_id: data.id, record_type: t })));
  if (e2) {
    await c.supabase.from("child_record_shares").update({ status: "revoked" }).eq("id", data.id);
    return { ok: false, error: friendly(e2.message, c.fil) };
  }
  done("/specialists/sharing");
  return { ok: true };
}

export async function revokeShare(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("child_record_shares").update({ status: "revoked" }).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done("/specialists/sharing");
  return { ok: true };
}

export async function deleteShare(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("child_record_shares").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done("/specialists/sharing");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Professionals: listing
// ---------------------------------------------------------------------------
const listingSchema = z.object({
  category_id: uuid,
  full_name: z.string().trim().min(3, "Full name: at least 3 characters").max(120),
  credentials_suffix: opt(60),
  professional_title: opt(80),
  bio: opt(2000),
  scope_of_practice: opt(2000),
  training: opt(2000),
  years_experience: z.coerce.number().int().min(0).max(70).nullable().optional(),
  autism_experience: opt(2000),
  focus_areas: z.array(z.enum(["autism_support", "speech_delay", "developmental_delay", "behavior", "sensory", "feeding"])).max(6),
  languages: z.array(z.enum(["en", "fil", "ceb", "ilo", "hil", "war", "bik", "pam", "pag", "other"])).min(1, "Choose at least one language"),
  offers_in_person: z.boolean(),
  offers_online: z.boolean(),
  contact_phone: opt(40),
  contact_email: z.string().trim().max(160).optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email"),
  website: https,
  booking_method: z.enum(["phone", "email", "website", "clinic_secretary", "walk_in", "in_app"]).nullable().optional(),
  booking_url: https,
  booking_notes: opt(500),
  fee_min: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
  fee_max: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
  fee_notes: opt(300),
  payment_options: z.array(z.enum(["cash", "card", "gcash", "maya", "bank_transfer", "hmo", "philhealth", "other"])).max(8),
  accepts_app_requests: z.boolean(),
  accepts_record_sharing: z.boolean(),
}).refine((v) => v.offers_in_person || v.offers_online, { message: "Choose in-person, online or both", path: ["offers_in_person"] })
  .refine((v) => v.fee_min == null || v.fee_max == null || v.fee_max >= v.fee_min, { message: "Maximum fee must be at least the minimum", path: ["fee_max"] });

export async function saveListing(input: z.input<typeof listingSchema>): Promise<ActionResult<{ id: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = listingSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { data: existing } = await c.supabase.from("specialists").select("id").eq("user_id", c.user.id).maybeSingle();
  const row = { ...p.data, fee_min: p.data.fee_min ?? null, fee_max: p.data.fee_max ?? null, booking_method: p.data.booking_method ?? null, years_experience: p.data.years_experience ?? null };
  const res = existing
    ? await c.supabase.from("specialists").update(row).eq("id", existing.id).select("id").single()
    : await c.supabase.from("specialists").insert({ ...row, user_id: c.user.id }).select("id").single();
  if (res.error) return { ok: false, error: friendly(res.error.message, c.fil) };
  done();
  return { ok: true, data: { id: res.data.id } };
}

/** Records how far a professional got in the registration wizard (never goes backwards). */
export async function setRegistrationStep(step: number): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const n = Math.min(5, Math.max(1, Math.floor(step)));
  const { data: sp } = await c.supabase.from("specialists").select("id,registration_step").eq("user_id", c.user.id).maybeSingle();
  if (!sp) return { ok: false, error: "No listing yet" };
  if (n > sp.registration_step) {
    const { error } = await c.supabase.from("specialists").update({ registration_step: n }).eq("id", sp.id);
    if (error) return { ok: false, error: friendly(error.message, c.fil) };
  }
  return { ok: true };
}

export async function setListingPhoto(specialistId: string, path: string | null): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  if (path && !path.startsWith(`${specialistId}/`)) return { ok: false, error: "Invalid file" };
  const { error } = await c.supabase.from("specialists").update({ photo_path: path }).eq("id", specialistId);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function submitListing(specialistId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.rpc("specialist_submit", { p_specialist: specialistId });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

const credentialSchema = z.object({
  specialist_id: uuid,
  credential_type: z.enum(["prc_license", "specialty_certification", "professional_certification", "qualification", "clinic_affiliation", "autism_training", "other"]),
  title: z.string().trim().min(3, "Title: at least 3 characters").max(160),
  issuing_body: z.string().trim().min(2, "Issuing body is required").max(160),
  credential_number: opt(60),
  issued_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal("").transform(() => null)),
  expires_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal("").transform(() => null)),
  is_primary: z.boolean(),
  document_path: z.string().max(400).optional().nullable(),
});

export async function saveCredential(input: z.input<typeof credentialSchema>, id?: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = credentialSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  if (p.data.document_path && !p.data.document_path.startsWith(`${p.data.specialist_id}/`)) return { ok: false, error: "Invalid file" };
  if (p.data.is_primary) {
    await c.supabase.from("specialist_credentials").update({ is_primary: false }).eq("specialist_id", p.data.specialist_id).eq("is_primary", true).neq("id", id ?? "00000000-0000-0000-0000-000000000000");
  }
  const { error } = id
    ? await c.supabase.from("specialist_credentials").update(p.data).eq("id", id)
    : await c.supabase.from("specialist_credentials").insert(p.data);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function deleteCredential(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { data } = await c.supabase.from("specialist_credentials").select("document_path").eq("id", id).maybeSingle();
  const { error } = await c.supabase.from("specialist_credentials").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  if (data?.document_path) await c.supabase.storage.from("specialist-credentials").remove([data.document_path]);
  done();
  return { ok: true };
}

const clinicSchema = z.object({
  specialist_id: uuid,
  name: z.string().trim().min(2, "Clinic name is required").max(160),
  kind: z.enum(["hospital", "clinic", "therapy_center", "school", "online_practice", "other"]),
  role: opt(120),
  phone: opt(40),
  email: z.string().trim().max(160).optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email"),
  website: https,
  schedule_notes: opt(500),
  address_line: z.string().trim().min(3, "Address is required").max(200),
  barangay: opt(100),
  city: z.string().trim().min(2, "City or municipality is required").max(100),
  province: opt(100),
  region: z.enum(["NCR", "CAR", "R1", "R2", "R3", "R4A", "MIMAROPA", "R5", "R6", "NIR", "R7", "R8", "R9", "R10", "R11", "R12", "R13", "BARMM"]),
  postal_code: z.string().trim().optional().transform((v) => (v ? v : null)).refine((v) => v === null || /^\d{4}$/.test(v), "Postal code has 4 digits"),
  latitude: z.coerce.number().min(4).max(22).nullable().optional(),
  longitude: z.coerce.number().min(114).max(128).nullable().optional(),
  maps_url: https,
});

export async function saveClinic(input: z.input<typeof clinicSchema>, clinicId?: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = clinicSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { address_line, barangay, city, province, region, postal_code, latitude, longitude, maps_url, ...clinic } = p.data;
  const loc = { address_line, barangay, city, province, region, postal_code, latitude: latitude ?? null, longitude: longitude ?? null, maps_url, specialist_id: clinic.specialist_id };
  let id = clinicId;
  if (id) {
    const { error } = await c.supabase.from("specialist_clinics").update(clinic).eq("id", id);
    if (error) return { ok: false, error: friendly(error.message, c.fil) };
    const { data: existing } = await c.supabase.from("clinic_locations").select("id").eq("clinic_id", id).eq("is_primary", true).maybeSingle();
    const { error: e2 } = existing
      ? await c.supabase.from("clinic_locations").update(loc).eq("id", existing.id)
      : await c.supabase.from("clinic_locations").insert({ ...loc, clinic_id: id });
    if (e2) return { ok: false, error: friendly(e2.message, c.fil) };
  } else {
    const { data, error } = await c.supabase.from("specialist_clinics").insert(clinic).select("id").single();
    if (error) return { ok: false, error: friendly(error.message, c.fil) };
    id = data.id;
    const { error: e2 } = await c.supabase.from("clinic_locations").insert({ ...loc, clinic_id: id });
    if (e2) {
      await c.supabase.from("specialist_clinics").delete().eq("id", id);
      return { ok: false, error: friendly(e2.message, c.fil) };
    }
  }
  done();
  return { ok: true };
}

export async function deleteClinic(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("specialist_clinics").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

const serviceSchema = z.object({
  specialist_id: uuid,
  service: z.enum(["autism_assessment", "developmental_assessment", "psychological_assessment", "consultation", "speech_therapy", "occupational_therapy", "feeding_therapy", "sensory_support", "behavior_support", "parent_coaching", "special_education", "other"]),
  description: opt(500),
  mode: z.enum(["in_person", "online", "both"]),
  duration_min: z.coerce.number().int().min(10).max(600).nullable().optional(),
  fee_min: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
  fee_max: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
});

export async function saveService(input: z.input<typeof serviceSchema>, id?: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = serviceSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const row = { ...p.data, duration_min: p.data.duration_min ?? null, fee_min: p.data.fee_min ?? null, fee_max: p.data.fee_max ?? null };
  const { error } = id
    ? await c.supabase.from("specialist_services").update(row).eq("id", id)
    : await c.supabase.from("specialist_services").insert(row);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function deleteService(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("specialist_services").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

const hoursSchema = z.object({
  specialist_id: uuid,
  clinic_id: uuid.nullable().optional(),
  weekday: z.coerce.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}/),
  end_time: z.string().regex(/^\d{2}:\d{2}/),
  mode: z.enum(["in_person", "online"]),
  notes: opt(200),
}).refine((v) => v.end_time > v.start_time, { message: "End time must be after start time", path: ["end_time"] });

export async function saveHours(input: z.input<typeof hoursSchema>): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = hoursSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { error } = await c.supabase.from("specialist_availability").insert({ ...p.data, clinic_id: p.data.clinic_id ?? null });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function deleteHours(id: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("specialist_availability").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Professionals: requests, shared records and notes
// ---------------------------------------------------------------------------
export async function respondToRequest(id: string, input: { status: "seen" | "confirmed" | "declined"; message?: string; starts_at?: string; mode?: "in_person" | "online" }): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const patch: Record<string, unknown> = { status: input.status, professional_message: input.message?.trim().slice(0, 1000) || null };
  if (input.status === "confirmed") {
    const d = new Date(input.starts_at ?? "");
    if (Number.isNaN(d.getTime())) return { ok: false, error: "Enter the confirmed date and time." };
    patch.confirmed_starts_at = d.toISOString();
    patch.confirmed_mode = input.mode ?? "in_person";
  }
  const { error } = await c.supabase.from("appointment_requests").update(patch).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done();
  return { ok: true };
}

export async function readSharedRecords(shareId: string, type: string): Promise<ActionResult<unknown>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { data, error } = await c.supabase.rpc("specialist_shared_records", { p_share: shareId, p_type: type });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  return { ok: true, data };
}

/** Opens a referral the parent shared (or attached to a request); access is logged. */
export async function openSharedDocument(input: { shareId?: string; requestId?: string; documentId: string }): Promise<ActionResult<{ url: string }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { data: path, error } = await c.supabase.rpc("specialist_open_document", {
    p_share: input.shareId ?? null, p_request: input.requestId ?? null, p_document: input.documentId,
  });
  if (error || !path) return { ok: false, error: friendly(error?.message ?? "Forbidden", c.fil) };
  const { data } = await c.supabase.storage.from("child-media").createSignedUrl(path as string, 300);
  if (!data?.signedUrl) return { ok: false, error: "File unavailable" };
  return { ok: true, data: { url: data.signedUrl } };
}

const noteSchema = z.object({
  share_id: uuid,
  note_type: z.enum(["consultation", "therapy_goal", "progress", "recommendation"]),
  title: z.string().trim().min(2, "Title is required").max(160),
  body: z.string().trim().min(2, "Write the note").max(8000),
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  goal_status: z.enum(["active", "achieved", "paused", "discontinued"]).nullable().optional(),
  shared_with_parent: z.boolean(),
});

export async function saveProNote(input: z.input<typeof noteSchema>, id?: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const p = noteSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstIssue(p.error) };
  const { error } = id
    ? await c.supabase.from("professional_notes").update(p.data).eq("id", id)
    : await c.supabase.from("professional_notes").insert(p.data);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(`/pro/shares/${p.data.share_id}`);
  return { ok: true };
}

export async function deleteProNote(id: string, shareId: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.from("professional_notes").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  done(`/pro/shares/${shareId}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Administrators: verification
// ---------------------------------------------------------------------------
export async function reviewCredential(id: string, status: string, method: string | null, notes: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.rpc("specialist_review_credential", { p_credential: id, p_status: status, p_method: method, p_notes: notes });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/admin");
  done();
  return { ok: true };
}

export async function reviewListing(id: string, status: string, notes: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.rpc("specialist_review_listing", { p_specialist: id, p_status: status, p_notes: notes });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/admin");
  done();
  return { ok: true };
}

export async function verifyDetail(kind: "clinic" | "availability" | "service_fee" | "fees" | "payment", id: string, verified: boolean, notes: string): Promise<ActionResult> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { error } = await c.supabase.rpc("specialist_verify_detail", { p_kind: kind, p_id: id, p_verified: verified, p_notes: notes });
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/admin");
  done();
  return { ok: true };
}

export async function runExpiryCheck(): Promise<ActionResult<{ count: number }>> {
  const c = await ctx(); if (!c) return NOT_SIGNED_IN;
  const { data, error } = await c.supabase.rpc("specialist_check_expiry");
  if (error) return { ok: false, error: friendly(error.message, c.fil) };
  revalidatePath("/admin");
  done();
  return { ok: true, data: { count: Number(data ?? 0) } };
}

/** Signed link to a private credential document (owner or admin only, by storage policy). */
export async function credentialDocumentUrl(path: string): Promise<string | null> {
  const c = await ctx(); if (!c) return null;
  if (!path || path.includes("..")) return null;
  const { data } = await c.supabase.storage.from("specialist-credentials").createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
