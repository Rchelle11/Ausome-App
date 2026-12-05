-- LittleSteps core schema
-- All child data lives in tables protected by Row Level Security (see 0002).
-- UUID primary keys, timestamps, foreign keys and check constraints throughout.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create or replace function public.try_uuid(p text)
returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  app_role text not null default 'parent'
    check (app_role in ('parent', 'therapist', 'reviewer', 'admin')),
  subscription_tier text not null default 'free'
    check (subscription_tier in ('free', 'premium', 'family')),
  ai_messages_used int not null default 0,
  ai_usage_period date not null default date_trunc('month', now())::date,
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.parent_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  display_name text not null default '',
  language text not null default 'en' check (language in ('en', 'fil')),
  phone text,
  avatar_path text,
  timezone text not null default 'Asia/Manila',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Child profile & sharing
-- ---------------------------------------------------------------------------
create table public.child_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  birthday date not null check (birthday <= current_date),
  gender text,
  photo_path text,
  developmental_history text,
  reported_diagnosis text,
  communication_abilities text,
  developmental_goals text,
  parent_notes text,
  current_therapies text,
  pediatrician_name text,
  pediatrician_contact text,
  is_demo boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index child_profiles_owner_idx on public.child_profiles(owner_id);

create table public.caregiver_permissions (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  invited_by uuid not null references public.users(id) on delete cascade,
  invited_email text not null,
  user_id uuid references public.users(id) on delete cascade,
  role text not null default 'caregiver'
    check (role in ('co_parent', 'caregiver', 'therapist', 'support')),
  permission_level text not null default 'view' check (permission_level in ('view', 'edit')),
  -- null = all areas; otherwise limited to the listed areas
  areas text[],
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  invite_token uuid not null default gen_random_uuid() unique,
  expires_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index caregiver_permissions_child_idx on public.caregiver_permissions(child_id);
create index caregiver_permissions_user_idx on public.caregiver_permissions(user_id);

create table public.child_preferences (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  kind text not null check (kind in ('like', 'dislike', 'helps')),
  category text not null,
  value text not null check (char_length(value) between 1 and 200),
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index child_preferences_child_idx on public.child_preferences(child_id, kind);

create table public.child_medical_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  record_type text not null check (record_type in ('condition', 'allergy', 'note')),
  title text not null,
  details text,
  allergy_confirmation text check (allergy_confirmation in ('parent_reported', 'medically_confirmed')),
  severity text check (severity in ('mild', 'moderate', 'severe', 'unknown')),
  recorded_on date,
  source text not null default 'parent' check (source in ('parent', 'clinician')),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index child_medical_records_child_idx on public.child_medical_records(child_id);

-- ---------------------------------------------------------------------------
-- Milestones
-- ---------------------------------------------------------------------------
create table public.developmental_milestones (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  title text not null,
  description text,
  category text not null check (category in (
    'communication', 'social', 'cognitive', 'sensory', 'motor', 'play', 'emotional', 'daily_living')),
  age_reference text,
  age_reference_source text,
  status text not null default 'not_yet' check (status in ('not_yet', 'emerging', 'with_support', 'independent')),
  first_observed date,
  assistance_level text check (assistance_level in ('full', 'partial', 'minimal', 'none')),
  notes text,
  media_path text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, child_id)
);
create index developmental_milestones_child_idx on public.developmental_milestones(child_id, category);

create table public.milestone_observations (
  id uuid primary key default gen_random_uuid(),
  milestone_id uuid not null,
  child_id uuid not null,
  status text not null check (status in ('not_yet', 'emerging', 'with_support', 'independent')),
  previous_status text,
  observed_on date not null default current_date,
  assistance_level text,
  notes text,
  source text not null default 'parent' check (source in ('parent', 'clinician')),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (milestone_id, child_id) references public.developmental_milestones(id, child_id) on delete cascade
);
create index milestone_observations_child_idx on public.milestone_observations(child_id, observed_on desc);

-- ---------------------------------------------------------------------------
-- Communication
-- ---------------------------------------------------------------------------
create table public.communication_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  kind text not null check (kind in (
    'babbling', 'sounds', 'gesture', 'pointing', 'sign', 'picture', 'aac',
    'understanding', 'word_combination', 'attempt')),
  description text not null,
  context text,
  observed_at timestamptz not null default now(),
  successful boolean,
  media_path text,
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index communication_records_child_idx on public.communication_records(child_id, observed_at desc);

create table public.vocabulary_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  word text not null,
  language text not null default 'en' check (language in ('en', 'fil', 'other')),
  word_type text not null default 'functional' check (word_type in (
    'first_word', 'functional', 'combination', 'approximation', 'phrase')),
  mode text not null default 'spoken' check (mode in ('spoken', 'sign', 'picture', 'aac', 'gesture', 'written')),
  first_used date not null default current_date,
  notes text,
  media_path text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vocabulary_records_child_idx on public.vocabulary_records(child_id, first_used desc);

create table public.aac_tiles (
  id uuid primary key default gen_random_uuid(),
  child_id uuid references public.child_profiles(id) on delete cascade, -- null = default board
  category text not null check (category in (
    'food', 'drinks', 'emotions', 'activities', 'people', 'places', 'help', 'break',
    'toilet', 'pain', 'yes', 'no', 'custom')),
  label_en text not null,
  label_fil text,
  phrase_en text,
  phrase_fil text,
  icon text, -- emoji or lucide icon name
  image_path text,
  audio_path text,
  position int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index aac_tiles_child_idx on public.aac_tiles(child_id, category);

-- ---------------------------------------------------------------------------
-- Sensory
-- ---------------------------------------------------------------------------
create table public.sensory_profiles (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  sense text not null check (sense in ('auditory', 'visual', 'tactile', 'taste', 'smell', 'movement', 'body_awareness')),
  response text not null check (response in ('seeks', 'enjoys', 'avoids', 'discomfort', 'preferred_environment', 'helps')),
  description text not null,
  intensity int check (intensity between 1 and 5),
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sensory_profiles_child_idx on public.sensory_profiles(child_id, sense);

create table public.sensory_observations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  sense text not null check (sense in ('auditory', 'visual', 'tactile', 'taste', 'smell', 'movement', 'body_awareness')),
  observed_at timestamptz not null default now(),
  situation text not null,
  child_response text,
  what_helped text,
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sensory_observations_child_idx on public.sensory_observations(child_id, observed_at desc);

-- ---------------------------------------------------------------------------
-- Feeding
-- ---------------------------------------------------------------------------
create table public.food_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  food_name text not null,
  preference text not null check (preference in ('loves', 'accepts', 'exploring', 'avoids', 'not_introduced')),
  texture text,
  temperature text,
  first_tried date,
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index food_records_child_idx on public.food_records(child_id, preference);

create table public.feeding_observations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack', 'drink')),
  occurred_at timestamptz not null default now(),
  foods_offered text,
  foods_accepted text,
  foods_refused text,
  new_foods text,
  texture text,
  temperature text check (temperature in ('cold', 'room', 'warm', 'hot')),
  presentation text,
  independence text check (independence in ('fed_by_adult', 'partial', 'independent')),
  duration_min int check (duration_min between 0 and 600),
  photo_path text,
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index feeding_observations_child_idx on public.feeding_observations(child_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Journal
-- ---------------------------------------------------------------------------
create table public.daily_journals (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  entry_type text not null default 'observation' check (entry_type in ('observation', 'activity', 'photo', 'note')),
  title text not null,
  occurred_at timestamptz not null default now(),
  mood text,
  notes text,
  photo_path text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index daily_journals_child_idx on public.daily_journals(child_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Behavior (CalmSteps)
-- ---------------------------------------------------------------------------
create table public.behavior_events (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  behavior_type text not null check (behavior_type in (
    'crying', 'hitting', 'throwing', 'running_away', 'self_injury', 'repetitive_movements',
    'refusal', 'transition_difficulty', 'emotional_distress', 'sensory_discomfort', 'other')),
  occurred_at timestamptz not null default now(),
  location text,
  duration_min int check (duration_min between 0 and 1440),
  intensity int check (intensity between 1 and 5),
  possible_triggers text,
  communication_attempts text,
  environment text,
  parent_response text,
  what_helped text,
  recovery text,
  notes text,
  uncertain boolean not null default false,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, child_id)
);
create index behavior_events_child_idx on public.behavior_events(child_id, occurred_at desc);

create table public.abc_observations (
  id uuid primary key default gen_random_uuid(),
  behavior_event_id uuid not null unique,
  child_id uuid not null,
  antecedent text,
  behavior text,
  consequence text,
  uncertain boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (behavior_event_id, child_id) references public.behavior_events(id, child_id) on delete cascade
);

create table public.calming_strategies (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  kind text not null check (kind in ('comfort_item', 'environment', 'communication_card', 'trigger', 'strategy', 'observation')),
  title text not null,
  description text,
  effectiveness int check (effectiveness between 1 and 5),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index calming_strategies_child_idx on public.calming_strategies(child_id, kind);

-- ---------------------------------------------------------------------------
-- Emotions
-- ---------------------------------------------------------------------------
create table public.emotion_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  emotion text not null check (emotion in ('happy', 'sad', 'angry', 'scared', 'tired', 'excited', 'worried', 'overwhelmed')),
  recorded_at timestamptz not null default now(),
  intensity int check (intensity between 1 and 5),
  reported_by text not null default 'parent_observed' check (reported_by in ('child_selected', 'parent_observed')),
  context text,
  what_helped text,
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index emotion_records_child_idx on public.emotion_records(child_id, recorded_at desc);

-- ---------------------------------------------------------------------------
-- Activities (sensory & learning library)
-- ---------------------------------------------------------------------------
create table public.activity_library (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.users(id) on delete cascade, -- null = global library item
  library text not null check (library in ('sensory', 'learning')),
  category text not null,
  title text not null,
  description text,
  objective text,
  materials text,
  instructions text,
  duration_min int,
  age_reference text,
  difficulty text check (difficulty in ('easy', 'medium', 'challenging')),
  adaptations text,
  safety_notes text,
  needs_professional_guidance boolean not null default false,
  review_status text not null default 'unreviewed'
    check (review_status in ('unreviewed', 'in_review', 'approved', 'changes_requested')),
  reviewed_by_name text,
  reviewer_credentials text,
  reviewed_at timestamptz,
  is_premium boolean not null default false,
  published boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index activity_library_lib_idx on public.activity_library(library, category);

create table public.activity_completions (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  activity_id uuid not null references public.activity_library(id) on delete cascade,
  completed_at timestamptz not null default now(),
  engagement int check (engagement between 1 and 5),
  assistance_level text check (assistance_level in ('full', 'partial', 'minimal', 'none')),
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index activity_completions_child_idx on public.activity_completions(child_id, completed_at desc);

-- ---------------------------------------------------------------------------
-- Routines
-- ---------------------------------------------------------------------------
create table public.daily_routines (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  name text not null,
  routine_type text not null default 'schedule' check (routine_type in ('schedule', 'first_then')),
  reminder_time time,
  active boolean not null default true,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, child_id)
);
create index daily_routines_child_idx on public.daily_routines(child_id);

create table public.routine_tasks (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null,
  child_id uuid not null,
  position int not null default 0,
  title text not null,
  icon text,
  image_path text,
  duration_min int check (duration_min between 0 and 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (routine_id, child_id) references public.daily_routines(id, child_id) on delete cascade
);
create index routine_tasks_routine_idx on public.routine_tasks(routine_id, position);

create table public.routine_logs (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null,
  child_id uuid not null,
  log_date date not null default current_date,
  completed_task_ids uuid[] not null default '{}',
  completed boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (routine_id, log_date),
  foreign key (routine_id, child_id) references public.daily_routines(id, child_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Daily living
-- ---------------------------------------------------------------------------
create table public.daily_living_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  skill text not null check (skill in (
    'eating', 'drinking', 'dressing', 'handwashing', 'toothbrushing', 'toileting', 'tidying', 'simple_tasks')),
  recorded_on date not null default current_date,
  assistance_level text not null check (assistance_level in ('full', 'partial', 'minimal', 'none')),
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index daily_living_records_child_idx on public.daily_living_records(child_id, recorded_on desc);

-- ---------------------------------------------------------------------------
-- Sleep & health
-- ---------------------------------------------------------------------------
create table public.sleep_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  sleep_type text not null check (sleep_type in ('night', 'nap')),
  start_at timestamptz not null,
  end_at timestamptz,
  night_wakings int check (night_wakings between 0 and 50),
  environment text,
  quality int check (quality between 1 and 5),
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at is null or end_at > start_at)
);
create index sleep_records_child_idx on public.sleep_records(child_id, start_at desc);

create table public.health_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  record_type text not null check (record_type in ('observation', 'illness', 'vaccination', 'growth', 'visit')),
  title text not null,
  recorded_on date not null default current_date,
  details text,
  provider text,
  source text not null default 'parent' check (source in ('parent', 'clinician')),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index health_records_child_idx on public.health_records(child_id, recorded_on desc);

-- Medication records store what a clinician prescribed, as written.
-- The app never calculates or recommends dosages.
create table public.medication_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  name text not null,
  prescribed_by text,
  instructions_as_prescribed text,
  start_date date,
  end_date date,
  notes text,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index medication_records_child_idx on public.medication_records(child_id);

-- ---------------------------------------------------------------------------
-- Therapy
-- ---------------------------------------------------------------------------
create table public.therapy_profiles (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  therapy_type text not null check (therapy_type in (
    'speech', 'occupational', 'behavioral', 'developmental', 'physical', 'special_education', 'other')),
  therapist_name text not null,
  credentials text,
  organization text,
  contact text,
  goals text,
  active boolean not null default true,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index therapy_profiles_child_idx on public.therapy_profiles(child_id);

create table public.therapy_sessions (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  therapy_profile_id uuid references public.therapy_profiles(id) on delete set null,
  session_date date not null default current_date,
  goals_worked_on text,
  summary text,
  home_activities text,
  progress_notes text,
  source text not null default 'parent' check (source in ('parent', 'clinician')),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index therapy_sessions_child_idx on public.therapy_sessions(child_id, session_date desc);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  title text not null,
  appointment_type text not null default 'other' check (appointment_type in (
    'pediatrician', 'therapy', 'specialist', 'vaccination', 'school', 'other')),
  starts_at timestamptz not null,
  location text,
  provider text,
  notes text,
  therapy_profile_id uuid references public.therapy_profiles(id) on delete set null,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index appointments_child_idx on public.appointments(child_id, starts_at);

-- ---------------------------------------------------------------------------
-- Files & reports
-- ---------------------------------------------------------------------------
create table public.uploaded_documents (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  category text not null default 'other',
  uploaded_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index uploaded_documents_child_idx on public.uploaded_documents(child_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  report_type text not null,
  start_date date not null,
  end_date date not null,
  summary jsonb not null default '{}'::jsonb,
  generated_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index reports_child_idx on public.reports(child_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Education & review workflow
-- ---------------------------------------------------------------------------
create table public.educational_content (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  content_type text not null default 'article' check (content_type in ('article', 'calm_guide')),
  category text not null,
  title text not null,
  summary text,
  body text,
  sections jsonb,  -- structured guide sections (CalmSteps guides)
  sources jsonb not null default '[]'::jsonb, -- [{title, url, publisher}]
  author text,
  reviewer_name text,
  reviewer_credentials text,
  last_reviewed date,
  version int not null default 1,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  review_status text not null default 'unreviewed'
    check (review_status in ('unreviewed', 'in_review', 'approved', 'changes_requested')),
  language text not null default 'en' check (language in ('en', 'fil')),
  search tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(body, '') || ' ' || coalesce(sections::text, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index educational_content_search_idx on public.educational_content using gin(search);
create index educational_content_cat_idx on public.educational_content(category, status);

create table public.content_reviews (
  id uuid primary key default gen_random_uuid(),
  content_id uuid references public.educational_content(id) on delete cascade,
  activity_id uuid references public.activity_library(id) on delete cascade,
  reviewer_id uuid default auth.uid() references public.users(id) on delete set null,
  reviewer_name text not null,
  reviewer_credentials text,
  decision text not null check (decision in ('approved', 'changes_requested', 'comment')),
  comments text,
  content_version int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((content_id is not null) <> (activity_id is not null))
);

-- ---------------------------------------------------------------------------
-- AI, notifications, audit, errors
-- ---------------------------------------------------------------------------
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  title text not null default 'New conversation',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_conversations_user_idx on public.ai_conversations(user_id, child_id, updated_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  child_id uuid references public.child_profiles(id) on delete cascade,
  kind text not null default 'reminder' check (kind in ('reminder', 'appointment', 'invite', 'system')),
  title text not null,
  body text,
  due_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, read_at, due_at);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  table_name text,
  record_id uuid,
  child_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
create index audit_logs_actor_idx on public.audit_logs(actor_id);

create table public.app_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid(),
  message text not null,
  path text,
  digest text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index app_errors_created_idx on public.app_errors(created_at desc);

-- updated_at triggers for every table that has the column
do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'updated_at'
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
