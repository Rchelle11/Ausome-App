import type { Lang } from "@/lib/i18n";

type L = Record<Lang, string>;
const l = (en: string, fil: string): L => ({ en, fil });

export const REGIONS: { code: string; name: string; group: string }[] = [
  { code: "NCR", name: "Metro Manila (NCR)", group: "Luzon" },
  { code: "R3", name: "Central Luzon (Region III)", group: "Luzon" },
  { code: "R4A", name: "CALABARZON (Region IV-A)", group: "Luzon" },
  { code: "CAR", name: "Cordillera (CAR)", group: "Luzon" },
  { code: "R1", name: "Ilocos Region (Region I)", group: "Luzon" },
  { code: "R2", name: "Cagayan Valley (Region II)", group: "Luzon" },
  { code: "MIMAROPA", name: "MIMAROPA", group: "Luzon" },
  { code: "R5", name: "Bicol Region (Region V)", group: "Luzon" },
  { code: "R6", name: "Western Visayas (Region VI)", group: "Visayas" },
  { code: "NIR", name: "Negros Island Region (NIR)", group: "Visayas" },
  { code: "R7", name: "Central Visayas (Region VII)", group: "Visayas" },
  { code: "R8", name: "Eastern Visayas (Region VIII)", group: "Visayas" },
  { code: "R9", name: "Zamboanga Peninsula (Region IX)", group: "Mindanao" },
  { code: "R10", name: "Northern Mindanao (Region X)", group: "Mindanao" },
  { code: "R11", name: "Davao Region (Region XI)", group: "Mindanao" },
  { code: "R12", name: "SOCCSKSARGEN (Region XII)", group: "Mindanao" },
  { code: "R13", name: "Caraga (Region XIII)", group: "Mindanao" },
  { code: "BARMM", name: "Bangsamoro (BARMM)", group: "Mindanao" },
];
export const regionName = (code?: string | null) => REGIONS.find((r) => r.code === code)?.name ?? code ?? "";

export const CONCERNS: { key: string; emoji: string; label: L }[] = [
  { key: "autism_assessment", emoji: "🔍", label: l("Autism assessment", "Autism assessment") },
  { key: "speech_delay", emoji: "🗣️", label: l("Speech delay", "Pagkaantala sa pagsasalita") },
  { key: "developmental_delay", emoji: "🌱", label: l("Developmental delay", "Pagkaantala sa development") },
  { key: "behavior", emoji: "🌈", label: l("Behavior concerns", "Behavior") },
  { key: "sensory", emoji: "🎧", label: l("Sensory difficulties", "Sensory") },
  { key: "feeding", emoji: "🍽️", label: l("Feeding concerns", "Pagkain") },
  { key: "autism_support", emoji: "💜", label: l("Autism support", "Suporta sa autism") },
];
export const FOCUS_AREAS = CONCERNS.filter((c) => c.key !== "autism_assessment");

export const LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" }, { code: "fil", label: "Filipino" }, { code: "ceb", label: "Cebuano" },
  { code: "ilo", label: "Ilocano" }, { code: "hil", label: "Hiligaynon" }, { code: "war", label: "Waray" },
  { code: "bik", label: "Bikol" }, { code: "pam", label: "Kapampangan" }, { code: "pag", label: "Pangasinan" }, { code: "other", label: "Other" },
];
export const langName = (c: string) => LANGUAGES.find((x) => x.code === c)?.label ?? c;

export const SERVICES: Record<string, L> = {
  autism_assessment: l("Autism assessment", "Autism assessment"),
  developmental_assessment: l("Developmental assessment", "Developmental assessment"),
  developmental_screening: l("Developmental screening", "Developmental screening"),
  psychological_assessment: l("Psychological assessment", "Psychological assessment"),
  consultation: l("Consultation", "Konsultasyon"),
  speech_therapy: l("Speech therapy", "Speech therapy"),
  occupational_therapy: l("Occupational therapy", "Occupational therapy"),
  physical_therapy: l("Physical therapy", "Physical therapy"),
  feeding_therapy: l("Feeding therapy", "Feeding therapy"),
  sensory_support: l("Sensory support", "Sensory support"),
  behavior_support: l("Behavior support", "Behavior support"),
  parent_coaching: l("Parent coaching", "Parent coaching"),
  special_education: l("Special education", "Special education"),
  other: l("Other service", "Iba pang serbisyo"),
};
/** Services each kind of profession may list (enforced again in the database). */
export const SERVICES_FOR_ROLE: Record<string, string[]> = {
  diagnosis: ["autism_assessment", "developmental_assessment", "developmental_screening", "consultation", "parent_coaching", "behavior_support", "other"],
  assessment: ["autism_assessment", "developmental_assessment", "developmental_screening", "psychological_assessment", "consultation", "parent_coaching", "behavior_support", "other"],
  screening: ["developmental_screening", "consultation", "parent_coaching", "other"],
  therapy: ["consultation", "speech_therapy", "occupational_therapy", "physical_therapy", "feeding_therapy", "sensory_support", "behavior_support", "parent_coaching", "other"],
  education: ["consultation", "special_education", "parent_coaching", "other"],
};

export const PAYMENTS: Record<string, string> = {
  cash: "Cash", card: "Card", gcash: "GCash", maya: "Maya", bank_transfer: "Bank transfer", hmo: "HMO", philhealth: "PhilHealth", other: "Other",
};

export const CREDENTIAL_TYPES: Record<string, L> = {
  prc_license: l("PRC licence", "PRC licence"),
  specialty_certification: l("Specialty certification", "Specialty certification"),
  professional_certification: l("Professional certification", "Professional certification"),
  qualification: l("Qualification / degree", "Kwalipikasyon / degree"),
  clinic_affiliation: l("Clinic or hospital affiliation", "Affiliation sa clinic o ospital"),
  autism_training: l("Autism-related training", "Training kaugnay ng autism"),
  other: l("Other", "Iba pa"),
};

export const VERIFY_STATUS: Record<string, { label: L; tone: "sage" | "amber" | "red" | "gray" | "sky" }> = {
  draft: { label: l("Draft", "Draft"), tone: "gray" },
  pending: { label: l("Pending", "Naghihintay"), tone: "amber" },
  under_review: { label: l("Under review", "Sinusuri"), tone: "sky" },
  needs_info: { label: l("Additional information required", "Kailangan ng dagdag na impormasyon"), tone: "amber" },
  verified: { label: l("Verified", "Beripikado"), tone: "sage" },
  rejected: { label: l("Rejected", "Tinanggihan"), tone: "red" },
  expired: { label: l("Expired", "Expired"), tone: "red" },
  suspended: { label: l("Paused", "Naka-pause"), tone: "red" },
};

export const RECORD_TYPES: { key: string; emoji: string; label: L; hint: L }[] = [
  { key: "profile_summary", emoji: "👶", label: l("Profile summary", "Buod ng profile"), hint: l("Age, history, goals and current therapies (no birthday or full name).", "Edad, kasaysayan, layunin at kasalukuyang therapy (walang birthday o buong pangalan).") },
  { key: "milestones", emoji: "🚩", label: l("Development milestones", "Mga milestone"), hint: l("Milestone status and history.", "Status at kasaysayan ng milestone.") },
  { key: "speech", emoji: "🗣️", label: l("Speech progress", "Pagsasalita"), hint: l("Communication records and words.", "Rekord ng komunikasyon at mga salita.") },
  { key: "sensory", emoji: "🎧", label: l("Sensory profile", "Sensory profile"), hint: l("Sensory preferences and observations.", "Sensory preferences at obserbasyon.") },
  { key: "feeding", emoji: "🍽️", label: l("Eating & feeding", "Pagkain"), hint: l("Foods and meal observations.", "Mga pagkain at obserbasyon sa kainan.") },
  { key: "behavior", emoji: "🌈", label: l("Behavior observations", "Obserbasyon sa behavior"), hint: l("Behavior events you logged.", "Mga behavior event na naitala mo.") },
  { key: "abc", emoji: "🔤", label: l("ABC records", "ABC records"), hint: l("Antecedent–behavior–consequence notes.", "Tala ng antecedent–behavior–consequence.") },
  { key: "sleep", emoji: "🌙", label: l("Sleep history", "Tulog"), hint: l("Sleep logs.", "Mga tala ng tulog.") },
  { key: "therapy", emoji: "🩺", label: l("Therapy records", "Therapy"), hint: l("Therapists, goals and session notes.", "Therapist, layunin at tala ng session.") },
  { key: "reports", emoji: "📄", label: l("Progress reports", "Mga report"), hint: l("Reports you exported.", "Mga report na na-export mo.") },
  { key: "development_guide", emoji: "🌱", label: l("Observation summaries", "Observation summaries"), hint: l("Summaries from the development guide.", "Mga buod mula sa development guide.") },
  { key: "referrals", emoji: "📎", label: l("Referral documents", "Referral documents"), hint: l("Files you uploaded as referrals.", "Mga file na in-upload mo bilang referral.") },
];
export const recordLabel = (k: string, lang: Lang) => RECORD_TYPES.find((r) => r.key === k)?.label[lang] ?? k;

export const REQUEST_STATUS: Record<string, { label: L; tone: "sage" | "amber" | "red" | "gray" | "sky" | "lavender" }> = {
  sent: { label: l("Sent", "Naipadala"), tone: "sky" },
  seen: { label: l("Seen", "Nakita na"), tone: "lavender" },
  confirmed: { label: l("Confirmed", "Kumpirmado"), tone: "sage" },
  declined: { label: l("Declined", "Tinanggihan"), tone: "red" },
  cancelled: { label: l("Cancelled", "Kinansela"), tone: "gray" },
  contacted: { label: l("Contacted clinic", "Nakipag-ugnayan sa clinic"), tone: "amber" },
};

export const APPT_STATUS: Record<string, L> = {
  scheduled: l("Scheduled", "Naka-schedule"), completed: l("Completed", "Tapos na"), cancelled: l("Cancelled", "Kinansela"), missed: l("Missed", "Hindi natuloy"),
};

export const NOTE_TYPES: Record<string, L> = {
  consultation: l("Consultation note", "Tala ng konsultasyon"),
  therapy_goal: l("Therapy goal", "Layunin sa therapy"),
  progress: l("Progress note", "Tala ng progreso"),
  recommendation: l("Recommendation", "Rekomendasyon"),
};

export const ROLE_NOTE: Record<string, L> = {
  diagnosis: l("Can assess and diagnose developmental conditions, including autism.", "Puwedeng sumuri at mag-diagnose ng developmental conditions, kasama ang autism."),
  assessment: l("Does psychological assessments that can be part of an autism evaluation.", "Gumagawa ng psychological assessment na puwedeng bahagi ng autism evaluation."),
  screening: l("Checks development at regular visits and refers to a specialist when needed. Usually does not make the autism diagnosis.", "Sinusuri ang development sa regular na check-up at nagre-refer sa espesyalista kung kailangan. Kadalasang hindi siya ang nagdi-diagnose ng autism."),
  therapy: l("Provides therapy and support. Does not diagnose autism.", "Nagbibigay ng therapy at suporta. Hindi nagdi-diagnose ng autism."),
  education: l("Provides learning support. Does not diagnose autism.", "Nagbibigay ng suporta sa pagkatuto. Hindi nagdi-diagnose ng autism."),
};

export const WEEKDAYS: L[] = [l("Sun", "Lin"), l("Mon", "Lun"), l("Tue", "Mar"), l("Wed", "Miy"), l("Thu", "Huw"), l("Fri", "Biy"), l("Sat", "Sab")];

export const peso = (n?: number | null) => (n == null ? "" : `₱${Number(n).toLocaleString("en-PH", { maximumFractionDigits: 0 })}`);
export const feeRange = (min?: number | null, max?: number | null) =>
  min != null && max != null && min !== max ? `${peso(min)}–${peso(max)}` : peso(min ?? max);

export const BOOKING_STATUS: Record<string, { label: L; tone: "sage" | "amber" | "red" | "gray" | "sky" | "lavender" }> = {
  pending: { label: l("Waiting for confirmation", "Naghihintay ng kumpirmasyon"), tone: "amber" },
  confirmed: { label: l("Confirmed", "Kumpirmado"), tone: "sage" },
  alternative_proposed: { label: l("Another time suggested", "May iminungkahing ibang oras"), tone: "sky" },
  reschedule_requested: { label: l("Reschedule requested", "Humiling ng bagong oras"), tone: "lavender" },
  cancelled_parent: { label: l("Cancelled by parent", "Kinansela ng magulang"), tone: "gray" },
  cancelled_professional: { label: l("Cancelled by professional", "Kinansela ng propesyonal"), tone: "red" },
  completed: { label: l("Completed", "Tapos na"), tone: "sage" },
  no_show: { label: l("No show", "Hindi dumating"), tone: "gray" },
};
export const ACTIVE_BOOKING = ["pending", "confirmed", "alternative_proposed", "reschedule_requested"];

/** Formats a time in Philippine time, whatever the device or server time zone. */
export const phTime = (iso: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) =>
  new Intl.DateTimeFormat(lang === "fil" ? "fil-PH" : "en-PH", { timeZone: "Asia/Manila", ...opts }).format(new Date(iso));
export const phDateKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(iso));
