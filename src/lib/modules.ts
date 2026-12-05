// Declarative definitions for every record type a parent can log.
// Shared by client forms (validation, rendering) and server actions
// (validation, table whitelisting). Adding a field here adds it everywhere.

export type Option = { value: string; label: string };
export type FieldType = "text" | "textarea" | "date" | "datetime" | "time" | "number" | "select" | "checkbox" | "rating" | "file";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: Option[];
  min?: number;
  max?: number;
  help?: string;
  placeholder?: string;
  wide?: boolean;
  /** stored in a related table (abc_observations) rather than the main table */
  related?: "abc";
  accept?: string;
  default?: string | number | boolean | "now" | "today";
};

export type ModuleConfig = {
  key: string;
  table: string;
  area: string;
  title: string;
  singular: string;
  description?: string;
  fields: Field[];
  titleField: string;
  dateField: string;
  orderField: string;
  badgeFields?: string[];
  filterField?: string;
  emptyHint: string;
  uploadArea?: string;
};

const opts = (...pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }));

export const ASSISTANCE = opts(["full", "Full assistance"], ["partial", "Partial assistance"], ["minimal", "Minimal assistance"], ["none", "Independent / no assistance"]);
export const SENSES = opts(["auditory", "Auditory (sound)"], ["visual", "Visual (sight)"], ["tactile", "Tactile (touch)"], ["taste", "Taste"], ["smell", "Smell"], ["movement", "Movement"], ["body_awareness", "Body awareness"]);
export const MILESTONE_CATEGORIES = opts(
  ["communication", "Speech & communication"], ["social", "Social interaction"], ["cognitive", "Cognitive development"],
  ["sensory", "Sensory preferences & regulation"], ["motor", "Fine & gross motor"], ["play", "Play development"],
  ["emotional", "Emotional development"], ["daily_living", "Daily living & independence"]);
export const MILESTONE_STATUS = opts(["not_yet", "Not yet observed"], ["emerging", "Emerging"], ["with_support", "With support"], ["independent", "Independent"]);
export const EMOTIONS = opts(["happy", "Happy"], ["sad", "Sad"], ["angry", "Angry"], ["scared", "Scared"], ["tired", "Tired"], ["excited", "Excited"], ["worried", "Worried"], ["overwhelmed", "Overwhelmed"]);
export const BEHAVIOR_TYPES = opts(
  ["crying", "Crying"], ["hitting", "Hitting"], ["throwing", "Throwing objects"], ["running_away", "Running away"],
  ["self_injury", "Self-injurious behavior"], ["repetitive_movements", "Repetitive movements"], ["refusal", "Refusal"],
  ["transition_difficulty", "Difficulty transitioning"], ["emotional_distress", "Emotional distress"],
  ["sensory_discomfort", "Sensory-related discomfort"], ["other", "Other"]);
export const DAILY_SKILLS = opts(["eating", "Eating independently"], ["drinking", "Drinking"], ["dressing", "Dressing"], ["handwashing", "Washing hands"], ["toothbrushing", "Brushing teeth"], ["toileting", "Toileting routine"], ["tidying", "Cleaning up toys"], ["simple_tasks", "Simple tasks"]);
export const THERAPY_TYPES = opts(["speech", "Speech therapy"], ["occupational", "Occupational therapy"], ["behavioral", "Behavioral support"], ["developmental", "Developmental therapy"], ["physical", "Physical therapy"], ["special_education", "Special education"], ["other", "Other"]);
export const FOOD_PREFS = opts(["loves", "Loves"], ["accepts", "Accepts"], ["exploring", "Still exploring"], ["avoids", "Avoids"], ["not_introduced", "Not yet introduced"]);

export const MODULES: Record<string, ModuleConfig> = {
  journal: {
    key: "journal", table: "daily_journals", area: "journal", title: "Daily journal", singular: "observation",
    titleField: "title", dateField: "occurred_at", orderField: "occurred_at", badgeFields: ["entry_type"], filterField: "entry_type",
    emptyHint: "Write down something you noticed today — big or small.", uploadArea: "journal",
    fields: [
      { name: "entry_type", label: "Type", type: "select", required: true, default: "observation", options: opts(["observation", "Observation"], ["activity", "Activity"], ["photo", "Photo"], ["note", "Note"]) },
      { name: "title", label: "Title", type: "text", required: true, placeholder: "e.g. Stacked five blocks", wide: true },
      { name: "occurred_at", label: "When", type: "datetime", required: true, default: "now" },
      { name: "mood", label: "Mood (optional)", type: "text", placeholder: "e.g. playful, tired" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
      { name: "photo_path", label: "Photo", type: "file", accept: "image/*", wide: true },
    ],
  },
  communication: {
    key: "communication", table: "communication_records", area: "communication", title: "Communication log", singular: "communication record",
    titleField: "description", dateField: "observed_at", orderField: "observed_at", badgeFields: ["kind"], filterField: "kind",
    emptyHint: "Record sounds, gestures, signs, pictures or AAC use. Every form of communication counts.", uploadArea: "communication",
    fields: [
      { name: "kind", label: "Type", type: "select", required: true, options: opts(["babbling", "Babbling"], ["sounds", "Sounds"], ["gesture", "Gesture"], ["pointing", "Pointing"], ["sign", "Sign"], ["picture", "Picture communication"], ["aac", "AAC use"], ["understanding", "Understanding an instruction"], ["word_combination", "Word combination"], ["attempt", "Communication attempt"]) },
      { name: "description", label: "What happened", type: "text", required: true, wide: true, placeholder: "e.g. Pointed at the fridge and said 'ma'" },
      { name: "observed_at", label: "When", type: "datetime", required: true, default: "now" },
      { name: "successful", label: "Message was understood", type: "checkbox" },
      { name: "context", label: "Context", type: "text", placeholder: "Where / with whom" },
      { name: "notes", label: "Parent observations", type: "textarea", wide: true },
      { name: "media_path", label: "Audio or video (optional)", type: "file", accept: "audio/*,video/*,image/*", wide: true },
    ],
  },
  vocabulary: {
    key: "vocabulary", table: "vocabulary_records", area: "communication", title: "Words & signs", singular: "word",
    titleField: "word", dateField: "first_used", orderField: "first_used", badgeFields: ["word_type", "mode", "language"], filterField: "word_type",
    emptyHint: "Add words, approximations, signs or AAC symbols your child uses.", uploadArea: "communication",
    fields: [
      { name: "word", label: "Word / sign / symbol", type: "text", required: true },
      { name: "language", label: "Language", type: "select", required: true, default: "en", options: opts(["en", "English"], ["fil", "Filipino"], ["other", "Other"]) },
      { name: "word_type", label: "Type", type: "select", required: true, default: "functional", options: opts(["first_word", "First word"], ["functional", "Functional word"], ["combination", "Word combination"], ["approximation", "Approximation"], ["phrase", "Phrase"]) },
      { name: "mode", label: "How it's expressed", type: "select", required: true, default: "spoken", options: opts(["spoken", "Spoken"], ["sign", "Sign"], ["picture", "Picture"], ["aac", "AAC"], ["gesture", "Gesture"], ["written", "Written"]) },
      { name: "first_used", label: "First used", type: "date", required: true, default: "today" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
      { name: "media_path", label: "Recording (optional)", type: "file", accept: "audio/*,video/*", wide: true },
    ],
  },
  sensoryProfile: {
    key: "sensoryProfile", table: "sensory_profiles", area: "sensory", title: "Sensory preferences", singular: "sensory preference",
    titleField: "description", dateField: "created_at", orderField: "created_at", badgeFields: ["sense", "response"], filterField: "sense",
    emptyHint: "Note what your child seeks, enjoys, avoids, or what helps them feel comfortable.",
    fields: [
      { name: "sense", label: "Sense", type: "select", required: true, options: SENSES },
      { name: "response", label: "My child…", type: "select", required: true, options: opts(["seeks", "Seeks this"], ["enjoys", "Enjoys this"], ["avoids", "Avoids this"], ["discomfort", "Feels discomfort"], ["preferred_environment", "Prefers this environment"], ["helps", "This helps them feel comfortable"]) },
      { name: "description", label: "Description", type: "text", required: true, wide: true, placeholder: "e.g. Covers ears when the blender is on" },
      { name: "intensity", label: "How strong is the response?", type: "rating", min: 1, max: 5 },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
  sensoryObs: {
    key: "sensoryObs", table: "sensory_observations", area: "sensory", title: "Sensory observations", singular: "sensory observation",
    titleField: "situation", dateField: "observed_at", orderField: "observed_at", badgeFields: ["sense"], filterField: "sense",
    emptyHint: "Log specific moments when a sensory experience stood out.",
    fields: [
      { name: "sense", label: "Sense", type: "select", required: true, options: SENSES },
      { name: "situation", label: "Situation", type: "text", required: true, wide: true },
      { name: "observed_at", label: "When", type: "datetime", required: true, default: "now" },
      { name: "child_response", label: "How my child responded", type: "textarea" },
      { name: "what_helped", label: "What helped", type: "textarea" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
  foods: {
    key: "foods", table: "food_records", area: "feeding", title: "Food preferences", singular: "food",
    titleField: "food_name", dateField: "created_at", orderField: "created_at", badgeFields: ["preference"], filterField: "preference",
    emptyHint: "Build a list of foods your child loves, accepts, is exploring or avoids.",
    fields: [
      { name: "food_name", label: "Food", type: "text", required: true },
      { name: "preference", label: "Preference", type: "select", required: true, options: FOOD_PREFS },
      { name: "texture", label: "Texture", type: "text", placeholder: "e.g. crunchy, smooth" },
      { name: "temperature", label: "Preferred temperature", type: "text" },
      { name: "first_tried", label: "First tried", type: "date" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
  meals: {
    key: "meals", table: "feeding_observations", area: "feeding", title: "Meals & drinks", singular: "meal",
    titleField: "foods_offered", dateField: "occurred_at", orderField: "occurred_at", badgeFields: ["meal_type", "independence"], filterField: "meal_type",
    emptyHint: "Log a meal: what was offered, accepted and refused.", uploadArea: "feeding",
    fields: [
      { name: "meal_type", label: "Meal", type: "select", required: true, options: opts(["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snack"], ["drink", "Drink"]) },
      { name: "occurred_at", label: "When", type: "datetime", required: true, default: "now" },
      { name: "foods_offered", label: "Foods offered", type: "text", required: true, wide: true },
      { name: "foods_accepted", label: "Accepted", type: "text" },
      { name: "foods_refused", label: "Refused", type: "text" },
      { name: "new_foods", label: "New foods introduced", type: "text" },
      { name: "texture", label: "Texture", type: "text" },
      { name: "temperature", label: "Temperature", type: "select", options: opts(["cold", "Cold"], ["room", "Room temperature"], ["warm", "Warm"], ["hot", "Hot"]) },
      { name: "presentation", label: "Presentation", type: "text", placeholder: "e.g. separated on plate" },
      { name: "independence", label: "Eating independence", type: "select", options: opts(["fed_by_adult", "Fed by adult"], ["partial", "Partly independent"], ["independent", "Independent"]) },
      { name: "duration_min", label: "Duration (minutes)", type: "number", min: 0, max: 600 },
      { name: "notes", label: "Parent observations", type: "textarea", wide: true },
      { name: "photo_path", label: "Food photo", type: "file", accept: "image/*", wide: true },
    ],
  },
  allergies: {
    key: "allergies", table: "child_medical_records", area: "health", title: "Allergies & medical notes", singular: "medical record",
    titleField: "title", dateField: "recorded_on", orderField: "created_at", badgeFields: ["record_type", "allergy_confirmation", "severity"], filterField: "record_type",
    emptyHint: "Record allergies (parent-reported or medically confirmed) and medical information.",
    fields: [
      { name: "record_type", label: "Type", type: "select", required: true, default: "allergy", options: opts(["allergy", "Allergy"], ["condition", "Condition"], ["note", "Medical note"]) },
      { name: "title", label: "Title", type: "text", required: true, placeholder: "e.g. Peanuts" },
      { name: "allergy_confirmation", label: "Allergy status", type: "select", options: opts(["parent_reported", "Parent-reported"], ["medically_confirmed", "Medically confirmed"]), help: "Keep these separate so clinicians know what has been confirmed." },
      { name: "severity", label: "Severity", type: "select", options: opts(["mild", "Mild"], ["moderate", "Moderate"], ["severe", "Severe"], ["unknown", "Unknown"]) },
      { name: "recorded_on", label: "Date", type: "date", default: "today" },
      { name: "source", label: "Source", type: "select", required: true, default: "parent", options: opts(["parent", "Parent observation"], ["clinician", "Clinician entry"]) },
      { name: "details", label: "Details", type: "textarea", wide: true },
    ],
  },
  behavior: {
    key: "behavior", table: "behavior_events", area: "behavior", title: "Behavior observations", singular: "behavior event",
    titleField: "behavior_type", dateField: "occurred_at", orderField: "occurred_at", badgeFields: ["behavior_type"], filterField: "behavior_type",
    emptyHint: "Record what happened before, during and after. Mark anything you're unsure about.",
    fields: [
      { name: "behavior_type", label: "Behavior", type: "select", required: true, options: BEHAVIOR_TYPES },
      { name: "occurred_at", label: "Date & time", type: "datetime", required: true, default: "now" },
      { name: "antecedent", label: "A — What happened before?", type: "textarea", related: "abc", wide: true },
      { name: "behavior", label: "B — What exactly happened?", type: "textarea", related: "abc", wide: true, help: "Describe what you saw and heard, without guessing the reason." },
      { name: "consequence", label: "C — What happened immediately afterward?", type: "textarea", related: "abc", wide: true },
      { name: "location", label: "Location", type: "text" },
      { name: "duration_min", label: "Duration (minutes)", type: "number", min: 0, max: 1440 },
      { name: "intensity", label: "Intensity", type: "rating", min: 1, max: 5 },
      { name: "possible_triggers", label: "Possible triggers (your guess)", type: "textarea" },
      { name: "communication_attempts", label: "Communication attempts", type: "textarea" },
      { name: "environment", label: "Environmental conditions", type: "text", placeholder: "noise, crowd, light, temperature" },
      { name: "parent_response", label: "How I responded", type: "textarea" },
      { name: "what_helped", label: "What helped", type: "textarea" },
      { name: "recovery", label: "Recovery observations", type: "textarea" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
      { name: "uncertain", label: "I'm not certain about parts of this observation", type: "checkbox", wide: true },
    ],
  },
  calming: {
    key: "calming", table: "calming_strategies", area: "behavior", title: "Calming profile", singular: "calming item",
    titleField: "title", dateField: "created_at", orderField: "created_at", badgeFields: ["kind"], filterField: "kind",
    emptyHint: "Build your child's calming profile: comfort items, triggers and what has helped.",
    fields: [
      { name: "kind", label: "Type", type: "select", required: true, options: opts(["comfort_item", "Favorite comfort item"], ["environment", "Preferred environment"], ["communication_card", "Helpful communication card"], ["trigger", "Known distress trigger"], ["strategy", "Strategy that has helped"], ["observation", "Parent observation"]) },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "description", label: "Details", type: "textarea", wide: true },
      { name: "effectiveness", label: "How helpful has this been?", type: "rating", min: 1, max: 5 },
    ],
  },
  emotions: {
    key: "emotions", table: "emotion_records", area: "emotions", title: "Emotion log", singular: "emotion",
    titleField: "emotion", dateField: "recorded_at", orderField: "recorded_at", badgeFields: ["emotion", "reported_by"], filterField: "emotion",
    emptyHint: "Tap an emotion card or record what you observed.",
    fields: [
      { name: "emotion", label: "Emotion", type: "select", required: true, options: EMOTIONS },
      { name: "reported_by", label: "Who identified it", type: "select", required: true, default: "parent_observed", options: opts(["child_selected", "My child selected it"], ["parent_observed", "Parent observation"]) },
      { name: "recorded_at", label: "When", type: "datetime", required: true, default: "now" },
      { name: "intensity", label: "Intensity", type: "rating", min: 1, max: 5 },
      { name: "context", label: "Context", type: "text", wide: true },
      { name: "what_helped", label: "What helped", type: "text" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
  dailyLiving: {
    key: "dailyLiving", table: "daily_living_records", area: "daily_living", title: "Daily living skills", singular: "skill record",
    titleField: "skill", dateField: "recorded_on", orderField: "recorded_on", badgeFields: ["skill", "assistance_level"], filterField: "skill",
    emptyHint: "Record how much help your child needed with everyday skills.",
    fields: [
      { name: "skill", label: "Skill", type: "select", required: true, options: DAILY_SKILLS },
      { name: "assistance_level", label: "Assistance level", type: "select", required: true, options: ASSISTANCE },
      { name: "recorded_on", label: "Date", type: "date", required: true, default: "today" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
  sleep: {
    key: "sleep", table: "sleep_records", area: "sleep", title: "Sleep & naps", singular: "sleep record",
    titleField: "sleep_type", dateField: "start_at", orderField: "start_at", badgeFields: ["sleep_type"], filterField: "sleep_type",
    emptyHint: "Log night sleep and naps, including night wakings.",
    fields: [
      { name: "sleep_type", label: "Type", type: "select", required: true, options: opts(["night", "Night sleep"], ["nap", "Nap"]) },
      { name: "start_at", label: "Fell asleep", type: "datetime", required: true },
      { name: "end_at", label: "Woke up", type: "datetime" },
      { name: "night_wakings", label: "Night wakings", type: "number", min: 0, max: 50 },
      { name: "quality", label: "Sleep quality (your impression)", type: "rating", min: 1, max: 5 },
      { name: "environment", label: "Sleep environment", type: "text", placeholder: "dark, fan on, co-sleeping…" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
  health: {
    key: "health", table: "health_records", area: "health", title: "Health journal", singular: "health record",
    titleField: "title", dateField: "recorded_on", orderField: "recorded_on", badgeFields: ["record_type", "source"], filterField: "record_type",
    emptyHint: "Record health observations, illnesses, vaccinations and doctor visits.",
    fields: [
      { name: "record_type", label: "Type", type: "select", required: true, options: opts(["observation", "Health observation"], ["illness", "Illness"], ["vaccination", "Vaccination"], ["growth", "Growth measurement"], ["visit", "Doctor visit"]) },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "recorded_on", label: "Date", type: "date", required: true, default: "today" },
      { name: "provider", label: "Provider / clinic", type: "text" },
      { name: "source", label: "Source", type: "select", required: true, default: "parent", options: opts(["parent", "Parent observation"], ["clinician", "Clinician entry"]) },
      { name: "details", label: "Details", type: "textarea", wide: true },
    ],
  },
  medications: {
    key: "medications", table: "medication_records", area: "health", title: "Medications", singular: "medication",
    description: "Record medications exactly as prescribed. LittleSteps never calculates or recommends doses.",
    titleField: "name", dateField: "start_date", orderField: "created_at",
    emptyHint: "Keep a record of medications prescribed by your child's doctor.",
    fields: [
      { name: "name", label: "Medication name", type: "text", required: true },
      { name: "prescribed_by", label: "Prescribed by", type: "text" },
      { name: "instructions_as_prescribed", label: "Instructions as written by the prescriber", type: "textarea", wide: true, help: "Copy exactly from the prescription label. Ask your doctor or pharmacist about any dosing questions." },
      { name: "start_date", label: "Start date", type: "date" },
      { name: "end_date", label: "End date", type: "date" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
  therapists: {
    key: "therapists", table: "therapy_profiles", area: "therapy", title: "Therapists & goals", singular: "therapist",
    titleField: "therapist_name", dateField: "created_at", orderField: "created_at", badgeFields: ["therapy_type"], filterField: "therapy_type",
    emptyHint: "Add your child's therapists and the goals you're working on together.",
    fields: [
      { name: "therapy_type", label: "Therapy type", type: "select", required: true, options: THERAPY_TYPES },
      { name: "therapist_name", label: "Therapist name", type: "text", required: true },
      { name: "credentials", label: "Credentials", type: "text", placeholder: "e.g. RSLP, OTRP" },
      { name: "organization", label: "Clinic / organization", type: "text" },
      { name: "contact", label: "Contact", type: "text" },
      { name: "goals", label: "Therapy goals", type: "textarea", wide: true },
      { name: "active", label: "Currently active", type: "checkbox", default: true },
    ],
  },
  sessions: {
    key: "sessions", table: "therapy_sessions", area: "therapy", title: "Session notes", singular: "session",
    titleField: "summary", dateField: "session_date", orderField: "session_date", badgeFields: ["source"],
    emptyHint: "Record what happened in therapy and what to practise at home.",
    fields: [
      { name: "session_date", label: "Session date", type: "date", required: true, default: "today" },
      { name: "summary", label: "Summary", type: "text", required: true, wide: true },
      { name: "goals_worked_on", label: "Goals worked on", type: "textarea" },
      { name: "home_activities", label: "Home activities", type: "textarea" },
      { name: "progress_notes", label: "Progress notes", type: "textarea", wide: true },
      { name: "source", label: "Entered by", type: "select", required: true, default: "parent", options: opts(["parent", "Parent"], ["clinician", "Clinician"]) },
    ],
  },
  appointments: {
    key: "appointments", table: "appointments", area: "therapy", title: "Appointments", singular: "appointment",
    titleField: "title", dateField: "starts_at", orderField: "starts_at", badgeFields: ["appointment_type"], filterField: "appointment_type",
    emptyHint: "Add pediatrician visits, therapy sessions and other appointments.",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "appointment_type", label: "Type", type: "select", required: true, default: "other", options: opts(["pediatrician", "Pediatrician"], ["therapy", "Therapy"], ["specialist", "Specialist"], ["vaccination", "Vaccination"], ["school", "School"], ["other", "Other"]) },
      { name: "starts_at", label: "Date & time", type: "datetime", required: true },
      { name: "location", label: "Location", type: "text" },
      { name: "provider", label: "Provider", type: "text" },
      { name: "notes", label: "Notes / questions to ask", type: "textarea", wide: true },
    ],
  },
  milestones: {
    key: "milestones", table: "developmental_milestones", area: "milestones", title: "Milestones", singular: "milestone",
    titleField: "title", dateField: "first_observed", orderField: "updated_at", badgeFields: ["category", "status"], filterField: "category",
    emptyHint: "Track skills your child is developing at their own pace.", uploadArea: "milestones",
    fields: [
      { name: "title", label: "Milestone", type: "text", required: true, wide: true },
      { name: "category", label: "Category", type: "select", required: true, options: MILESTONE_CATEGORIES },
      { name: "status", label: "Status", type: "select", required: true, default: "not_yet", options: MILESTONE_STATUS },
      { name: "first_observed", label: "Date first observed", type: "date" },
      { name: "assistance_level", label: "Level of assistance", type: "select", options: ASSISTANCE },
      { name: "age_reference", label: "Age reference (optional)", type: "text", help: "A general reference only — every child develops at their own pace." },
      { name: "age_reference_source", label: "Reference source", type: "text" },
      { name: "description", label: "Description", type: "textarea", wide: true },
      { name: "notes", label: "Parent notes", type: "textarea", wide: true },
      { name: "media_path", label: "Photo or video", type: "file", accept: "image/*,video/*", wide: true },
    ],
  },
};

export function getModule(key: string): ModuleConfig | null {
  return Object.prototype.hasOwnProperty.call(MODULES, key) ? MODULES[key] : null;
}

export function optionLabel(mod: ModuleConfig, field: string, value: unknown): string {
  const f = mod.fields.find((x) => x.name === field);
  const o = f?.options?.find((x) => x.value === value);
  return o?.label ?? (typeof value === "string" ? value.replace(/_/g, " ") : String(value ?? ""));
}
