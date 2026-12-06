-- Find a Specialist: directory, credential verification, appointment requests,
-- consent-based child record sharing and the professional portal.
--
-- Principles enforced here, not just in the UI:
--  * A listing is public (to signed-in parents) only while an administrator has
--    verified it AND its primary credential is verified and unexpired.
--  * A verified licence is never treated as verified autism training: each
--    credential is reviewed separately, and only diagnosis/assessment
--    professions may list autism or developmental assessment as a service.
--  * Credential numbers and documents are visible only to the professional and
--    administrators. The public sees a masked number.
--  * Professionals never get direct access to child tables. They read only the
--    record types a parent ticked, for an unexpired, unrevoked share, through
--    specialist_shared_records(), which writes an access log entry every time.
--  * No appointment slots are invented: clinic hours are labelled as such and
--    live booking needs a real provider (none is connected in this version).

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.specialist_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  position int not null default 0,
  emoji text not null,
  name_en text not null,
  name_fil text not null,
  -- How this profession usually relates to autism. Used to word profiles and to
  -- limit which services can be listed.
  autism_role text not null check (autism_role in ('diagnosis', 'assessment', 'therapy', 'education')),
  scope_en text not null,
  scope_fil text not null,
  credential_hint text not null, -- guidance for administrators
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.specialist_categories (slug, position, emoji, name_en, name_fil, autism_role, scope_en, scope_fil, credential_hint) values
('developmental-pediatrician', 1, '🩺', 'Developmental Pediatrician', 'Developmental Pediatrician', 'diagnosis',
 'A pediatrician with further training in child development and behavior. Can assess development and diagnose developmental conditions, including autism, and guide treatment and therapy referrals.',
 'Pediatrician na may dagdag na training sa development at behavior ng bata. Puwedeng sumuri ng development at mag-diagnose ng developmental conditions, kasama ang autism, at magbigay ng referral sa therapy.',
 'PRC physician licence plus developmental-behavioral pediatrics subspecialty training/certification. Verify the licence with PRC and the subspecialty with the issuing society or training institution.'),
('child-neurologist', 2, '🧠', 'Child Neurologist', 'Child Neurologist', 'diagnosis',
 'A physician who specialises in the brain and nervous system in children, such as seizures, movement or muscle concerns and developmental delays. Many also evaluate children for autism.',
 'Doktor na espesyalista sa utak at nervous system ng bata, gaya ng seizure, problema sa galaw o kalamnan, at developmental delay. Marami rin ang sumusuri ng autism.',
 'PRC physician licence plus child neurology specialty training/certification. Verify both separately.'),
('child-psychiatrist', 3, '💬', 'Child Psychiatrist', 'Child Psychiatrist', 'diagnosis',
 'A physician who specialises in children''s mental health, emotions and behavior. Can diagnose conditions, including autism, and prescribe medicine when needed.',
 'Doktor na espesyalista sa mental health, emosyon at behavior ng bata. Puwedeng mag-diagnose, kasama ang autism, at magreseta ng gamot kung kailangan.',
 'PRC physician licence plus child and adolescent psychiatry training/certification.'),
('child-psychologist', 4, '🧩', 'Child Psychologist', 'Child Psychologist', 'assessment',
 'Does psychological and developmental assessments, such as thinking, learning, behavior and emotions, and supports families. Licensed psychologists with the right training may take part in autism assessments. They do not prescribe medicine.',
 'Gumagawa ng psychological at developmental assessment (pag-iisip, pagkatuto, behavior at emosyon) at sumusuporta sa pamilya. Ang mga lisensyadong psychologist na may tamang training ay puwedeng makibahagi sa autism assessment. Hindi sila nagrereseta ng gamot.',
 'PRC psychologist licence. Check separately for autism assessment training (e.g. standardised assessment tools).'),
('speech-language-pathologist', 5, '🗣️', 'Speech-Language Pathologist', 'Speech-Language Pathologist', 'therapy',
 'Assesses and supports communication, language, speech, social communication and feeding or swallowing. Supports autistic children''s communication, including AAC. Does not diagnose autism.',
 'Sumusuri at tumutulong sa komunikasyon, wika, pagsasalita, social communication, at pagkain o paglunok. Tumutulong sa komunikasyon ng batang autistic, kasama ang AAC. Hindi nagdi-diagnose ng autism.',
 'Professional certification or registration as applicable (check current Philippine regulation and the professional association). Verify training separately.'),
('occupational-therapist', 6, '✋', 'Occupational Therapist', 'Occupational Therapist', 'therapy',
 'Helps children with everyday skills, such as fine motor skills, self-care, play, sensory processing and regulation, and school readiness. Does not diagnose autism.',
 'Tumutulong sa pang-araw-araw na kakayahan ng bata: fine motor, self-care, laro, sensory processing at regulation, at kahandaan sa paaralan. Hindi nagdi-diagnose ng autism.',
 'PRC occupational therapist licence. Check sensory or autism-related training separately.'),
('behavioral-specialist', 7, '🌈', 'Qualified Behavioral Specialist', 'Qualified Behavioral Specialist', 'therapy',
 'Helps families understand behavior and build communication, coping and daily-living skills using respectful, evidence-based approaches. Does not diagnose autism. Check their certification and how they include your child''s wellbeing and consent.',
 'Tumutulong sa pamilya na maunawaan ang behavior at magturo ng komunikasyon, coping at daily-living skills gamit ang magalang at evidence-based na paraan. Hindi nagdi-diagnose ng autism. Alamin ang certification nila at kung paano nila iniingatan ang kapakanan ng bata.',
 '"Behavior specialist" is not a protected title. Verify a recognised certification from its issuing body, and the supervising arrangement where relevant.'),
('special-education', 8, '🎒', 'Special Education Professional', 'Special Education Professional', 'education',
 'Plans and teaches individualised learning for children with different learning needs, at school or in a centre, and works with families and therapists. Does not diagnose autism.',
 'Nagpaplano at nagtuturo ng indibidwal na pagkatuto para sa mga batang may iba''t ibang pangangailangan, sa paaralan o center, kasama ang pamilya at therapist. Hindi nagdi-diagnose ng autism.',
 'PRC professional teacher licence (LPT) where applicable, plus special education training or degree. Verify each separately.');

-- Philippine regions (PSA codes; NIR = Negros Island Region)
create or replace function public.ph_region_valid(p text)
returns boolean language sql immutable set search_path = public as $$
  select p = any (array['NCR', 'CAR', 'R1', 'R2', 'R3', 'R4A', 'MIMAROPA', 'R5', 'R6', 'NIR', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12', 'R13', 'BARMM']);
$$;

-- ---------------------------------------------------------------------------
-- Directory
-- ---------------------------------------------------------------------------
create table public.specialists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.users(id) on delete set null, -- portal account (null = listing managed by admins)
  category_id uuid not null references public.specialist_categories(id),
  full_name text not null check (char_length(full_name) between 3 and 120),
  credentials_suffix text check (char_length(credentials_suffix) <= 60),
  photo_path text,
  bio text check (char_length(bio) <= 2000),
  scope_of_practice text check (char_length(scope_of_practice) <= 2000),
  training text check (char_length(training) <= 2000),
  autism_experience text check (char_length(autism_experience) <= 2000),
  focus_areas text[] not null default '{}'
    check (focus_areas <@ array['autism_support', 'speech_delay', 'developmental_delay', 'behavior', 'sensory', 'feeding']),
  languages text[] not null default array['en', 'fil']
    check (cardinality(languages) between 1 and 10 and languages <@ array['en', 'fil', 'ceb', 'ilo', 'hil', 'war', 'bik', 'pam', 'pag', 'other']),
  offers_in_person boolean not null default true,
  offers_online boolean not null default false,
  contact_phone text check (char_length(contact_phone) <= 40),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  website text check (website is null or website ~* '^https://'),
  booking_method text check (booking_method in ('phone', 'email', 'website', 'clinic_secretary', 'walk_in', 'in_app')),
  booking_url text check (booking_url is null or booking_url ~* '^https://'),
  booking_notes text check (char_length(booking_notes) <= 500),
  fee_min numeric(10, 2) check (fee_min is null or fee_min >= 0),
  fee_max numeric(10, 2) check (fee_max is null or fee_max >= 0),
  fee_notes text check (char_length(fee_notes) <= 300),
  fees_verified_at timestamptz,
  payment_options text[] not null default '{}'
    check (payment_options <@ array['cash', 'card', 'gcash', 'maya', 'bank_transfer', 'hmo', 'philhealth', 'other']),
  payment_verified_at timestamptz,
  accepts_app_requests boolean not null default false,
  accepts_record_sharing boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'under_review', 'verified', 'rejected', 'expired', 'suspended')),
  status_note text check (char_length(status_note) <= 1000),
  verified_at timestamptz,
  last_reviewed_at timestamptz,
  is_seed boolean not null default false,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fee_max is null or fee_min is null or fee_max >= fee_min),
  check (offers_in_person or offers_online)
);
create index specialists_category_idx on public.specialists(category_id, status);
create index specialists_status_idx on public.specialists(status);

create table public.specialist_credentials (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  credential_type text not null check (credential_type in (
    'prc_license', 'specialty_certification', 'professional_certification', 'qualification',
    'clinic_affiliation', 'autism_training', 'other')),
  title text not null check (char_length(title) between 3 and 160),
  issuing_body text not null check (char_length(issuing_body) between 2 and 160),
  credential_number text check (char_length(credential_number) <= 60),
  issued_on date check (issued_on <= current_date),
  expires_on date,
  document_path text,
  is_primary boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'under_review', 'verified', 'rejected', 'expired')),
  verification_method text check (verification_method in ('prc_online', 'issuing_body', 'document_review', 'clinic_contact', 'direct_contact', 'other')),
  review_notes text check (char_length(review_notes) <= 1000),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_on is null or issued_on is null or expires_on > issued_on)
);
create unique index specialist_credentials_primary_idx on public.specialist_credentials(specialist_id) where is_primary;
create index specialist_credentials_specialist_idx on public.specialist_credentials(specialist_id, status);
create index specialist_credentials_expiry_idx on public.specialist_credentials(expires_on) where status = 'verified';

-- Review history (append-only; written by definer functions)
create table public.specialist_verifications (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  credential_id uuid references public.specialist_credentials(id) on delete set null,
  kind text not null check (kind in ('submission', 'credential', 'listing', 'clinic', 'fees', 'payment', 'availability', 'expiry')),
  status text not null check (status in ('pending', 'under_review', 'verified', 'rejected', 'expired', 'suspended', 'cleared')),
  method text check (method in ('prc_online', 'issuing_body', 'document_review', 'clinic_contact', 'direct_contact', 'automatic', 'other')),
  notes text check (char_length(notes) <= 1000),
  actor_id uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index specialist_verifications_specialist_idx on public.specialist_verifications(specialist_id, created_at desc);

create table public.specialist_clinics (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  kind text not null default 'clinic' check (kind in ('hospital', 'clinic', 'therapy_center', 'school', 'online_practice', 'other')),
  role text check (char_length(role) <= 120),
  phone text check (char_length(phone) <= 40),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  website text check (website is null or website ~* '^https://'),
  schedule_notes text check (char_length(schedule_notes) <= 500),
  position int not null default 0,
  verified_at timestamptz,
  verified_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, specialist_id)
);
create index specialist_clinics_specialist_idx on public.specialist_clinics(specialist_id, position);

create table public.clinic_locations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  specialist_id uuid not null,
  address_line text not null check (char_length(address_line) between 3 and 200),
  barangay text check (char_length(barangay) <= 100),
  city text not null check (char_length(city) between 2 and 100),
  province text check (char_length(province) <= 100),
  region text not null check (public.ph_region_valid(region)),
  postal_code text check (postal_code ~ '^[0-9]{4}$'),
  latitude numeric(8, 5) check (latitude between 4 and 22),
  longitude numeric(8, 5) check (longitude between 114 and 128),
  maps_url text check (maps_url is null or maps_url ~* '^https://'),
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (clinic_id, specialist_id) references public.specialist_clinics(id, specialist_id) on delete cascade,
  check ((latitude is null) = (longitude is null))
);
create index clinic_locations_region_idx on public.clinic_locations(region, city);
create index clinic_locations_specialist_idx on public.clinic_locations(specialist_id);

create table public.specialist_services (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  service text not null check (service in (
    'autism_assessment', 'developmental_assessment', 'psychological_assessment', 'consultation',
    'speech_therapy', 'occupational_therapy', 'feeding_therapy', 'sensory_support', 'behavior_support',
    'parent_coaching', 'special_education', 'other')),
  description text check (char_length(description) <= 500),
  mode text not null default 'in_person' check (mode in ('in_person', 'online', 'both')),
  duration_min int check (duration_min between 10 and 600),
  fee_min numeric(10, 2) check (fee_min is null or fee_min >= 0),
  fee_max numeric(10, 2) check (fee_max is null or fee_max >= 0),
  fee_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fee_max is null or fee_min is null or fee_max >= fee_min)
);
create index specialist_services_specialist_idx on public.specialist_services(specialist_id, service);

-- Clinic hours (NOT bookable slots). source = 'booking_provider' is reserved
-- for a future verified booking integration and cannot be set by professionals.
create table public.specialist_availability (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  clinic_id uuid references public.specialist_clinics(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  mode text not null default 'in_person' check (mode in ('in_person', 'online')),
  source text not null default 'clinic_schedule' check (source in ('clinic_schedule', 'booking_provider')),
  notes text check (char_length(notes) <= 200),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index specialist_availability_specialist_idx on public.specialist_availability(specialist_id, weekday);

create table public.specialist_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, specialist_id)
);

-- ---------------------------------------------------------------------------
-- Appointments
-- ---------------------------------------------------------------------------
create table public.appointment_requests (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  -- in_app: sent to the professional's portal. external: the parent contacts
  -- the clinic themselves and keeps track of it here.
  channel text not null check (channel in ('in_app', 'external')),
  child_label text not null check (char_length(child_label) between 1 and 40),
  child_age_months int,
  concerns text[] not null default '{}'
    check (concerns <@ array['autism_assessment', 'autism_support', 'speech_delay', 'developmental_delay', 'behavior', 'sensory', 'feeding', 'other']),
  reason text not null check (char_length(reason) between 3 and 1500),
  preferred_mode text not null default 'either' check (preferred_mode in ('in_person', 'online', 'either')),
  preferred_times text check (char_length(preferred_times) <= 300),
  contact_method text not null default 'app' check (contact_method in ('phone', 'email', 'app')),
  contact_value text check (char_length(contact_value) <= 120),
  referral_document_id uuid references public.uploaded_documents(id) on delete set null,
  status text not null default 'sent' check (status in ('sent', 'seen', 'confirmed', 'declined', 'cancelled', 'contacted')),
  professional_message text check (char_length(professional_message) <= 1000),
  confirmed_starts_at timestamptz,
  confirmed_mode text check (confirmed_mode in ('in_person', 'online')),
  appointment_id uuid references public.appointments(id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (contact_method = 'app' or contact_value is not null)
);
create index appointment_requests_parent_idx on public.appointment_requests(parent_id, created_at desc);
create index appointment_requests_specialist_idx on public.appointment_requests(specialist_id, status, created_at desc);
create index appointment_requests_child_idx on public.appointment_requests(child_id);

-- Reuse the existing appointments table (child-scoped, "therapy" area).
alter table public.appointments
  add column specialist_id uuid references public.specialists(id) on delete set null,
  add column request_id uuid references public.appointment_requests(id) on delete set null,
  add column status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled', 'missed')),
  add column mode text check (mode in ('in_person', 'online')),
  add column reminder_at timestamptz;
create index appointments_specialist_idx on public.appointments(specialist_id);

-- Parent-entered consultation notes, recommendations and follow-ups.
create table public.consultation_records (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  specialist_id uuid references public.specialists(id) on delete set null,
  professional_name text check (char_length(professional_name) <= 120),
  consultation_date date not null default current_date,
  notes text check (char_length(notes) <= 5000),
  recommendations text check (char_length(recommendations) <= 3000),
  follow_up_date date,
  follow_up_done boolean not null default false,
  document_id uuid references public.uploaded_documents(id) on delete set null,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index consultation_records_child_idx on public.consultation_records(child_id, consultation_date desc);

-- ---------------------------------------------------------------------------
-- Consent-based sharing
-- ---------------------------------------------------------------------------
create table public.child_record_shares (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  child_label text not null check (char_length(child_label) between 1 and 40),
  records_from date not null default (current_date - 180),
  expires_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'revoked')),
  message text check (char_length(message) <= 500),
  consent_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_accessed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index child_record_shares_child_idx on public.child_record_shares(child_id, status);
create index child_record_shares_specialist_idx on public.child_record_shares(specialist_id, status);

create table public.shared_record_permissions (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.child_record_shares(id) on delete cascade,
  record_type text not null check (record_type in (
    'profile_summary', 'milestones', 'speech', 'sensory', 'feeding', 'behavior', 'abc',
    'sleep', 'therapy', 'reports', 'development_guide', 'referrals')),
  created_at timestamptz not null default now(),
  unique (share_id, record_type)
);

-- Clinical documentation written by the professional. Kept apart from
-- parent-entered observations; shown to the parent only when the professional
-- chooses to share it.
create table public.professional_notes (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.child_record_shares(id) on delete cascade,
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.users(id) on delete cascade,
  note_type text not null check (note_type in ('consultation', 'therapy_goal', 'progress', 'recommendation')),
  title text not null check (char_length(title) between 2 and 160),
  body text not null check (char_length(body) between 2 and 8000),
  session_date date not null default current_date,
  goal_status text check (goal_status in ('active', 'achieved', 'paused', 'discontinued')),
  shared_with_parent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((note_type = 'therapy_goal') = (goal_status is not null))
);
create index professional_notes_share_idx on public.professional_notes(share_id, session_date desc);
create index professional_notes_child_idx on public.professional_notes(child_id) where shared_with_parent;

create table public.professional_access_logs (
  id uuid primary key default gen_random_uuid(),
  share_id uuid references public.child_record_shares(id) on delete cascade,
  request_id uuid references public.appointment_requests(id) on delete cascade,
  specialist_id uuid references public.specialists(id) on delete set null,
  actor_id uuid references public.users(id) on delete set null,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  record_type text not null,
  action text not null check (action in ('view', 'open_document', 'note_created', 'note_updated', 'note_deleted')),
  created_at timestamptz not null default now()
);
create index professional_access_logs_child_idx on public.professional_access_logs(child_id, created_at desc);
create index professional_access_logs_share_idx on public.professional_access_logs(share_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.specialist_listed(p_specialist uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.specialists s
    where s.id = p_specialist and s.status = 'verified'
      and exists (select 1 from public.specialist_credentials c
                  where c.specialist_id = s.id and c.is_primary and c.status = 'verified'
                    and (c.expires_on is null or c.expires_on >= current_date)));
$$;

create or replace function public.specialist_owner(p_specialist uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.specialists s where s.id = p_specialist and s.user_id = auth.uid() and auth.uid() is not null);
$$;

create or replace function public.specialist_can_view(p_specialist uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.specialist_listed(p_specialist) or public.specialist_owner(p_specialist) or public.is_admin();
$$;

-- True while a share is usable by the professional signed in now.
create or replace function public.specialist_share_active(p_share uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.child_record_shares s join public.specialists sp on sp.id = s.specialist_id
    where s.id = p_share and s.status = 'active' and s.expires_at > now()
      and sp.user_id = auth.uid() and auth.uid() is not null and public.specialist_listed(sp.id));
$$;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------
create or replace function public.guard_specialist()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_admin boolean := public.is_admin() or public.app_internal();
begin
  if tg_op = 'INSERT' then
    if not v_admin then
      new.user_id := auth.uid();
      new.status := 'draft';
      new.is_seed := false;
    elsif new.status not in ('draft', 'pending') and not public.app_internal() then
      new.status := 'draft';
    end if;
    new.verified_at := null; new.last_reviewed_at := null; new.status_note := null;
    if not public.app_internal() then
      new.fees_verified_at := null; new.payment_verified_at := null;
    end if;
  else
    if not public.app_internal() then
      -- Status and verification stamps change only through review functions.
      new.status := old.status; new.verified_at := old.verified_at; new.last_reviewed_at := old.last_reviewed_at;
      new.status_note := old.status_note; new.is_seed := old.is_seed; new.created_by := old.created_by;
      if not public.is_admin() then new.user_id := old.user_id; end if;
      new.fees_verified_at := case when new.fee_min is distinct from old.fee_min or new.fee_max is distinct from old.fee_max
        or new.fee_notes is distinct from old.fee_notes then null else old.fees_verified_at end;
      new.payment_verified_at := case when new.payment_options is distinct from old.payment_options then null else old.payment_verified_at end;
      -- Identity changes take a verified listing back to review (unlisted).
      if old.status = 'verified' and (new.full_name is distinct from old.full_name
          or new.category_id is distinct from old.category_id or new.credentials_suffix is distinct from old.credentials_suffix) then
        new.status := 'under_review';
        new.status_note := 'Name, profession or credentials changed — re-verification needed.';
      end if;
    end if;
  end if;
  -- Requests and record sharing need a portal account.
  if new.user_id is null then
    new.accepts_app_requests := false;
    new.accepts_record_sharing := false;
    if new.booking_method = 'in_app' then new.booking_method := null; end if;
  end if;
  return new;
end $$;
create trigger guard_specialist before insert or update on public.specialists
  for each row execute function public.guard_specialist();

create or replace function public.guard_specialist_credential()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.app_internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
  elsif new.credential_type is distinct from old.credential_type or new.title is distinct from old.title
     or new.issuing_body is distinct from old.issuing_body or new.credential_number is distinct from old.credential_number
     or new.issued_on is distinct from old.issued_on or new.expires_on is distinct from old.expires_on
     or new.document_path is distinct from old.document_path or new.is_primary is distinct from old.is_primary then
    new.status := 'pending';
  else
    new.status := old.status;
  end if;
  if tg_op = 'INSERT' or new.status = 'pending' then
    new.verification_method := null; new.review_notes := null; new.reviewed_by := null; new.reviewed_at := null;
  else
    new.verification_method := old.verification_method; new.review_notes := old.review_notes;
    new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
  end if;
  if new.document_path is not null and split_part(new.document_path, '/', 1) <> new.specialist_id::text then
    raise exception 'INVALID_DOCUMENT';
  end if;
  return new;
end $$;
create trigger guard_specialist_credential before insert or update on public.specialist_credentials
  for each row execute function public.guard_specialist_credential();

-- Editing a clinic, location, service fee or hours clears its verification.
create or replace function public.guard_specialist_detail()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  if tg_table_name = 'specialist_services' then
    select c.autism_role into v_role from public.specialists s join public.specialist_categories c on c.id = s.category_id
    where s.id = new.specialist_id;
    if new.service in ('autism_assessment', 'developmental_assessment') and v_role not in ('diagnosis', 'assessment') then
      raise exception 'SERVICE_NOT_IN_SCOPE';
    end if;
    if new.service = 'psychological_assessment' and v_role <> 'assessment' then
      raise exception 'SERVICE_NOT_IN_SCOPE';
    end if;
  end if;
  if public.app_internal() then return new; end if;
  if tg_table_name = 'specialist_clinics' then
    if tg_op = 'INSERT' or row(new.name, new.kind, new.role, new.phone, new.email, new.website) is distinct from row(old.name, old.kind, old.role, old.phone, old.email, old.website) then
      new.verified_at := null; new.verified_by := null;
    else
      new.verified_at := old.verified_at; new.verified_by := old.verified_by;
    end if;
  elsif tg_table_name = 'specialist_services' then
    if tg_op = 'INSERT' or new.fee_min is distinct from old.fee_min or new.fee_max is distinct from old.fee_max then
      new.fee_verified_at := null;
    else
      new.fee_verified_at := old.fee_verified_at;
    end if;
  elsif tg_table_name = 'specialist_availability' then
    new.source := 'clinic_schedule';
    if tg_op = 'INSERT' or row(new.weekday, new.start_time, new.end_time, new.mode, new.clinic_id) is distinct from row(old.weekday, old.start_time, old.end_time, old.mode, old.clinic_id) then
      new.verified_at := null;
    else
      new.verified_at := old.verified_at;
    end if;
  end if;
  return new;
end $$;
create trigger guard_specialist_clinic before insert or update on public.specialist_clinics
  for each row execute function public.guard_specialist_detail();
create trigger guard_specialist_service before insert or update on public.specialist_services
  for each row execute function public.guard_specialist_detail();
create trigger guard_specialist_availability before insert or update on public.specialist_availability
  for each row execute function public.guard_specialist_detail();

-- Moving or editing an address clears the clinic's verification.
create or replace function public.clinic_location_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.app_internal() then
    update public.specialist_clinics set verified_at = null, verified_by = null
    where id = coalesce(new.clinic_id, old.clinic_id) and verified_at is not null;
  end if;
  return coalesce(new, old);
end $$;
create trigger clinic_location_changed after insert or update or delete on public.clinic_locations
  for each row execute function public.clinic_location_changed();

create or replace function public.guard_appointment_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_sp public.specialists;
  v_parent boolean;
  v_pro boolean;
  v_birthday date;
begin
  select * into v_sp from public.specialists where id = new.specialist_id;
  if tg_op = 'INSERT' then
    if public.app_internal() then return new; end if;
    new.parent_id := auth.uid();
    if not public.has_child_access(new.child_id, 'therapy', true) then raise exception 'Forbidden'; end if;
    if not public.specialist_listed(new.specialist_id) then raise exception 'SPECIALIST_NOT_AVAILABLE'; end if;
    if new.channel = 'in_app' and not (v_sp.accepts_app_requests and v_sp.user_id is not null) then
      raise exception 'REQUESTS_NOT_ACCEPTED';
    end if;
    if new.channel = 'in_app' and (select count(*) from public.appointment_requests r
        where r.parent_id = auth.uid() and r.channel = 'in_app' and r.created_at > now() - interval '1 day') >= 10 then
      raise exception 'REQUEST_RATE_LIMIT';
    end if;
    if new.referral_document_id is not null and not exists (
        select 1 from public.uploaded_documents d where d.id = new.referral_document_id and d.child_id = new.child_id) then
      raise exception 'INVALID_DOCUMENT';
    end if;
    select birthday into v_birthday from public.child_profiles where id = new.child_id;
    new.child_age_months := (extract(year from age(current_date, v_birthday)) * 12 + extract(month from age(current_date, v_birthday)))::int;
    new.status := case when new.channel = 'in_app' then 'sent' else 'contacted' end;
    new.professional_message := null; new.confirmed_starts_at := null; new.confirmed_mode := null;
    new.appointment_id := null; new.responded_at := null;
    return new;
  end if;

  if public.app_internal() then return new; end if;
  v_parent := old.parent_id = auth.uid();
  v_pro := old.channel = 'in_app' and v_sp.user_id = auth.uid();
  -- fixed fields
  new.parent_id := old.parent_id; new.child_id := old.child_id; new.specialist_id := old.specialist_id;
  new.channel := old.channel; new.child_age_months := old.child_age_months; new.appointment_id := old.appointment_id;
  new.created_at := old.created_at;

  if v_pro and not v_parent then
    new.child_label := old.child_label; new.concerns := old.concerns; new.reason := old.reason;
    new.preferred_mode := old.preferred_mode; new.preferred_times := old.preferred_times;
    new.contact_method := old.contact_method; new.contact_value := old.contact_value;
    new.referral_document_id := old.referral_document_id;
    if old.status in ('cancelled') then raise exception 'REQUEST_CLOSED'; end if;
    if new.status not in ('seen', 'confirmed', 'declined') then raise exception 'INVALID_STATUS'; end if;
    if new.status = 'confirmed' and (new.confirmed_starts_at is null or new.confirmed_starts_at < now() - interval '1 day') then
      raise exception 'CONFIRMED_TIME_REQUIRED';
    end if;
    if new.status is distinct from old.status then new.responded_at := now(); end if;
  elsif v_parent then
    new.professional_message := old.professional_message; new.responded_at := old.responded_at;
    if old.channel = 'in_app' then
      new.confirmed_starts_at := old.confirmed_starts_at; new.confirmed_mode := old.confirmed_mode;
      if new.status is distinct from old.status and new.status <> 'cancelled' then raise exception 'INVALID_STATUS'; end if;
      if old.status <> 'sent' then
        new.reason := old.reason; new.concerns := old.concerns; new.child_label := old.child_label;
        new.referral_document_id := old.referral_document_id;
      end if;
    else
      -- External requests: the parent records what the clinic told them.
      if new.status not in ('contacted', 'confirmed', 'cancelled') then raise exception 'INVALID_STATUS'; end if;
      if new.status = 'confirmed' and new.confirmed_starts_at is null then raise exception 'CONFIRMED_TIME_REQUIRED'; end if;
    end if;
    if new.referral_document_id is distinct from old.referral_document_id and new.referral_document_id is not null
       and not exists (select 1 from public.uploaded_documents d where d.id = new.referral_document_id and d.child_id = new.child_id) then
      raise exception 'INVALID_DOCUMENT';
    end if;
  else
    raise exception 'Forbidden';
  end if;
  return new;
end $$;
create trigger guard_appointment_request before insert or update on public.appointment_requests
  for each row execute function public.guard_appointment_request();

-- Notifications and the confirmed appointment are created by the system.
create or replace function public.after_appointment_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_sp public.specialists;
  v_appt uuid;
begin
  select * into v_sp from public.specialists where id = new.specialist_id;
  if tg_op = 'INSERT' and new.channel = 'in_app' and v_sp.user_id is not null then
    insert into public.notifications (user_id, kind, title, body)
    values (v_sp.user_id, 'appointment', 'New appointment request', 'A parent sent you a request in LittleSteps. Open your professional portal to reply.');
  end if;
  if tg_op = 'UPDATE' and new.status = 'confirmed' and old.status is distinct from 'confirmed'
     and new.appointment_id is null and new.confirmed_starts_at is not null then
    insert into public.appointments (child_id, title, appointment_type, starts_at, provider, location, specialist_id, request_id, status, mode, created_by)
    values (new.child_id, 'Appointment with ' || v_sp.full_name, 'specialist', new.confirmed_starts_at, v_sp.full_name,
            case when new.confirmed_mode = 'online' then 'Online' else null end,
            new.specialist_id, new.id, 'scheduled', new.confirmed_mode, new.parent_id)
    returning id into v_appt;
    perform set_config('littlesteps.internal', 'on', true);
    update public.appointment_requests set appointment_id = v_appt where id = new.id;
    perform set_config('littlesteps.internal', '', true);
  end if;
  if tg_op = 'UPDATE' and new.channel = 'in_app' and new.status is distinct from old.status and new.status in ('confirmed', 'declined', 'seen') then
    insert into public.notifications (user_id, child_id, kind, title, body)
    values (new.parent_id, new.child_id, 'appointment',
      case new.status when 'confirmed' then 'Appointment confirmed' when 'declined' then 'Appointment request declined' else 'Request seen by the professional' end,
      v_sp.full_name || coalesce(': ' || new.professional_message, ''));
  end if;
  if tg_op = 'UPDATE' and new.channel = 'in_app' and new.status = 'cancelled' and old.status <> 'cancelled' and v_sp.user_id is not null then
    insert into public.notifications (user_id, kind, title, body)
    values (v_sp.user_id, 'appointment', 'Appointment request cancelled', 'A parent cancelled their request.');
  end if;
  return new;
end $$;
create trigger after_appointment_request after insert or update on public.appointment_requests
  for each row execute function public.after_appointment_request();

create or replace function public.guard_record_share()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_sp public.specialists;
begin
  if public.app_internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.owner_id := auth.uid();
    if not public.is_child_owner(new.child_id) then raise exception 'ONLY_OWNER_CAN_SHARE'; end if;
    select * into v_sp from public.specialists where id = new.specialist_id;
    if not public.specialist_listed(new.specialist_id) or v_sp.user_id is null or not v_sp.accepts_record_sharing then
      raise exception 'SHARING_NOT_AVAILABLE';
    end if;
    if new.expires_at <= now() or new.expires_at > now() + interval '366 days' then raise exception 'INVALID_EXPIRY'; end if;
    new.status := 'active'; new.consent_at := now(); new.revoked_at := null; new.last_accessed_at := null;
  else
    new.child_id := old.child_id; new.owner_id := old.owner_id; new.specialist_id := old.specialist_id;
    new.consent_at := old.consent_at; new.last_accessed_at := old.last_accessed_at;
    if old.status = 'revoked' then
      new.status := 'revoked'; new.revoked_at := old.revoked_at; new.expires_at := old.expires_at;
    elsif new.status = 'revoked' then
      new.revoked_at := now();
    end if;
    if new.status = 'active' and new.expires_at is distinct from old.expires_at
       and (new.expires_at <= now() or new.expires_at > now() + interval '366 days') then
      raise exception 'INVALID_EXPIRY';
    end if;
  end if;
  return new;
end $$;
create trigger guard_record_share before insert or update on public.child_record_shares
  for each row execute function public.guard_record_share();

create or replace function public.guard_professional_note()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_share public.child_record_shares;
begin
  if tg_op in ('INSERT', 'UPDATE') then
    if not public.specialist_share_active(coalesce(new.share_id, old.share_id)) then raise exception 'SHARE_NOT_ACTIVE'; end if;
    select * into v_share from public.child_record_shares where id = new.share_id;
    new.child_id := v_share.child_id;
    new.specialist_id := v_share.specialist_id;
    if tg_op = 'INSERT' then new.author_id := auth.uid();
    else new.author_id := old.author_id; new.share_id := old.share_id; new.created_at := old.created_at; end if;
    if new.note_type <> 'therapy_goal' then new.goal_status := null;
    elsif new.goal_status is null then new.goal_status := 'active'; end if;
  end if;
  return new;
end $$;
create trigger guard_professional_note before insert or update on public.professional_notes
  for each row execute function public.guard_professional_note();

create or replace function public.log_professional_note()
returns trigger language plpgsql security definer set search_path = public as $$
declare r public.professional_notes := coalesce(new, old);
begin
  insert into public.professional_access_logs (share_id, specialist_id, actor_id, child_id, record_type, action)
  values (r.share_id, r.specialist_id, auth.uid(), r.child_id, 'professional_notes',
          case tg_op when 'INSERT' then 'note_created' when 'UPDATE' then 'note_updated' else 'note_deleted' end);
  return r;
end $$;
create trigger log_professional_note after insert or update or delete on public.professional_notes
  for each row execute function public.log_professional_note();

create or replace function public.guard_consultation_record()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.document_id is not null and not exists (
      select 1 from public.uploaded_documents d where d.id = new.document_id and d.child_id = new.child_id) then
    raise exception 'INVALID_DOCUMENT';
  end if;
  if new.appointment_id is not null and not exists (
      select 1 from public.appointments a where a.id = new.appointment_id and a.child_id = new.child_id) then
    raise exception 'Forbidden';
  end if;
  return new;
end $$;
create trigger guard_consultation_record before insert or update on public.consultation_records
  for each row execute function public.guard_consultation_record();

-- ---------------------------------------------------------------------------
-- Professional: submit for verification
-- ---------------------------------------------------------------------------
create or replace function public.specialist_submit(p_specialist uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.specialists;
begin
  select * into v from public.specialists where id = p_specialist;
  if not found or v.user_id is distinct from auth.uid() then raise exception 'Forbidden'; end if;
  if v.status not in ('draft', 'rejected', 'expired', 'under_review') then raise exception 'ALREADY_SUBMITTED'; end if;
  if not exists (select 1 from public.specialist_credentials c where c.specialist_id = p_specialist and c.is_primary) then
    raise exception 'PRIMARY_CREDENTIAL_REQUIRED';
  end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.specialists set status = 'pending', status_note = null where id = p_specialist;
  insert into public.specialist_verifications (specialist_id, kind, status, notes) values (p_specialist, 'submission', 'pending', 'Submitted for verification');
  perform set_config('littlesteps.internal', '', true);
end $$;

-- ---------------------------------------------------------------------------
-- Administrator review
-- ---------------------------------------------------------------------------
create or replace function public.specialist_review_credential(p_credential uuid, p_status text, p_method text, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare c public.specialist_credentials; v_owner uuid;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  select * into c from public.specialist_credentials where id = p_credential;
  if not found then raise exception 'Not found'; end if;
  select user_id into v_owner from public.specialists where id = c.specialist_id;
  if v_owner = auth.uid() then raise exception 'CANNOT_REVIEW_OWN'; end if;
  if p_status not in ('under_review', 'verified', 'rejected', 'expired') then raise exception 'INVALID_STATUS'; end if;
  if p_status in ('verified', 'rejected') and char_length(btrim(coalesce(p_notes, ''))) < 5 then raise exception 'NOTES_REQUIRED'; end if;
  if p_status = 'verified' and p_method is null then raise exception 'METHOD_REQUIRED'; end if;
  if p_status = 'verified' and c.expires_on is not null and c.expires_on < current_date then raise exception 'CREDENTIAL_EXPIRED'; end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.specialist_credentials set status = p_status, verification_method = p_method, review_notes = p_notes,
    reviewed_by = auth.uid(), reviewed_at = now() where id = p_credential;
  insert into public.specialist_verifications (specialist_id, credential_id, kind, status, method, notes)
  values (c.specialist_id, p_credential, 'credential', p_status, p_method, p_notes);
  -- A listing whose primary credential is no longer verified leaves the directory.
  if c.is_primary and p_status <> 'verified' then
    update public.specialists set status = case when p_status = 'expired' then 'expired' else 'under_review' end,
      status_note = 'Primary credential ' || p_status where id = c.specialist_id and status = 'verified';
  end if;
  perform set_config('littlesteps.internal', '', true);
end $$;

create or replace function public.specialist_review_listing(p_specialist uuid, p_status text, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v public.specialists;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  select * into v from public.specialists where id = p_specialist;
  if not found then raise exception 'Not found'; end if;
  if v.user_id = auth.uid() then raise exception 'CANNOT_REVIEW_OWN'; end if;
  if p_status not in ('under_review', 'verified', 'rejected', 'suspended') then raise exception 'INVALID_STATUS'; end if;
  if char_length(btrim(coalesce(p_notes, ''))) < 5 then raise exception 'NOTES_REQUIRED'; end if;
  if p_status = 'verified' and not exists (
      select 1 from public.specialist_credentials c where c.specialist_id = p_specialist and c.is_primary
        and c.status = 'verified' and (c.expires_on is null or c.expires_on >= current_date)) then
    raise exception 'PRIMARY_CREDENTIAL_NOT_VERIFIED';
  end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.specialists set status = p_status, status_note = p_notes, last_reviewed_at = now(),
    verified_at = case when p_status = 'verified' then now() else verified_at end
  where id = p_specialist;
  insert into public.specialist_verifications (specialist_id, kind, status, notes) values (p_specialist, 'listing', p_status, p_notes);
  if v.user_id is not null then
    insert into public.notifications (user_id, kind, title, body) values (v.user_id, 'system',
      case p_status when 'verified' then 'Your listing is verified' when 'rejected' then 'Your listing needs changes'
        when 'suspended' then 'Your listing is paused' else 'Your listing is under review' end, p_notes);
  end if;
  perform set_config('littlesteps.internal', '', true);
end $$;

-- Verify (or clear) a clinic, fee, payment options or clinic hours.
create or replace function public.specialist_verify_detail(p_kind text, p_id uuid, p_verified boolean, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v_specialist uuid; v_owner uuid;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  v_specialist := case p_kind
    when 'clinic' then (select specialist_id from public.specialist_clinics where id = p_id)
    when 'availability' then (select specialist_id from public.specialist_availability where id = p_id)
    when 'service_fee' then (select specialist_id from public.specialist_services where id = p_id)
    when 'fees' then p_id when 'payment' then p_id end;
  if v_specialist is null then raise exception 'Not found'; end if;
  select user_id into v_owner from public.specialists where id = v_specialist;
  if v_owner = auth.uid() then raise exception 'CANNOT_REVIEW_OWN'; end if;
  if p_verified and char_length(btrim(coalesce(p_notes, ''))) < 5 then raise exception 'NOTES_REQUIRED'; end if;
  perform set_config('littlesteps.internal', 'on', true);
  if p_kind = 'clinic' then
    update public.specialist_clinics set verified_at = case when p_verified then now() end, verified_by = case when p_verified then auth.uid() end where id = p_id;
  elsif p_kind = 'availability' then
    update public.specialist_availability set verified_at = case when p_verified then now() end where id = p_id;
  elsif p_kind = 'service_fee' then
    update public.specialist_services set fee_verified_at = case when p_verified then now() end where id = p_id;
  elsif p_kind = 'fees' then
    update public.specialists set fees_verified_at = case when p_verified then now() end where id = p_id;
  elsif p_kind = 'payment' then
    update public.specialists set payment_verified_at = case when p_verified then now() end where id = p_id;
  else
    raise exception 'INVALID_KIND';
  end if;
  insert into public.specialist_verifications (specialist_id, kind, status, notes)
  values (v_specialist, case when p_kind = 'service_fee' then 'fees' else p_kind end, case when p_verified then 'verified' else 'cleared' end, p_notes);
  perform set_config('littlesteps.internal', '', true);
end $$;

-- Credential expiry monitoring: mark expired credentials and take listings with
-- an expired primary credential out of the directory. Run from the admin
-- dashboard (and safe to schedule). Listing visibility already checks expiry
-- at read time, so nothing expired is ever shown in between runs.
create or replace function public.specialist_check_expiry()
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; r record;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'Forbidden'; end if;
  perform set_config('littlesteps.internal', 'on', true);
  for r in update public.specialist_credentials set status = 'expired', reviewed_at = now()
           where status = 'verified' and expires_on is not null and expires_on < current_date
           returning id, specialist_id, is_primary loop
    n := n + 1;
    insert into public.specialist_verifications (specialist_id, credential_id, kind, status, method, notes)
    values (r.specialist_id, r.id, 'expiry', 'expired', 'automatic', 'Credential passed its expiry date');
    if r.is_primary then
      update public.specialists set status = 'expired', status_note = 'Primary credential expired' where id = r.specialist_id and status = 'verified';
    end if;
  end loop;
  perform set_config('littlesteps.internal', '', true);
  return n;
end $$;

-- Public view of credentials: verified, unexpired, number masked.
create or replace function public.specialist_public_credentials(p_specialist uuid)
returns table (id uuid, credential_type text, title text, issuing_body text, number_hint text, verified_at timestamptz, expires_on date)
language sql stable security definer set search_path = public as $$
  select c.id, c.credential_type, c.title, c.issuing_body,
         case when c.credential_number is null then null
              else repeat('•', 4) || right(c.credential_number, least(3, greatest(char_length(c.credential_number) - 3, 0))) end,
         c.reviewed_at, c.expires_on
  from public.specialist_credentials c
  where c.specialist_id = p_specialist and public.specialist_can_view(p_specialist)
    and c.status = 'verified' and (c.expires_on is null or c.expires_on >= current_date)
  order by c.is_primary desc, c.credential_type;
$$;

-- ---------------------------------------------------------------------------
-- Search (security invoker: RLS decides what is visible)
-- ---------------------------------------------------------------------------
create or replace function public.specialist_search(
  p_q text default null, p_category text default null, p_concern text default null,
  p_region text default null, p_city text default null, p_online boolean default null,
  p_in_person boolean default null, p_language text default null, p_available boolean default null,
  p_lat numeric default null, p_lng numeric default null, p_limit int default 20, p_offset int default 0)
returns table (specialist_id uuid, distance_km numeric, total bigint)
language sql stable set search_path = public as $$
  with base as (
    select s.id,
      (select min(round((6371 * acos(least(1, greatest(-1,
          cos(radians(p_lat)) * cos(radians(l.latitude)) * cos(radians(l.longitude) - radians(p_lng))
          + sin(radians(p_lat)) * sin(radians(l.latitude))))))::numeric, 1))
       from public.clinic_locations l where l.specialist_id = s.id and l.latitude is not null and p_lat is not null) as dist
    from public.specialists s
    join public.specialist_categories c on c.id = s.category_id
    where public.specialist_listed(s.id)
      and (p_category is null or c.slug = p_category)
      and (p_q is null or s.full_name ilike '%' || p_q || '%' or s.training ilike '%' || p_q || '%'
           or exists (select 1 from public.specialist_clinics k where k.specialist_id = s.id and k.name ilike '%' || p_q || '%'))
      and (p_concern is null
           or (p_concern = 'autism_assessment' and exists (select 1 from public.specialist_services v where v.specialist_id = s.id and v.service = 'autism_assessment'))
           or (p_concern <> 'autism_assessment' and p_concern = any (s.focus_areas)))
      and (p_region is null or exists (select 1 from public.clinic_locations l where l.specialist_id = s.id and l.region = p_region))
      and (p_city is null or exists (select 1 from public.clinic_locations l where l.specialist_id = s.id and l.city ilike '%' || p_city || '%'))
      and (p_online is not true or s.offers_online)
      and (p_in_person is not true or s.offers_in_person)
      and (p_language is null or p_language = any (s.languages))
      and (p_available is not true or exists (select 1 from public.specialist_availability a
            where a.specialist_id = s.id and a.verified_at > now() - interval '90 days'))
  )
  select id, dist, count(*) over () from base
  order by dist nulls last, (select full_name from public.specialists where specialists.id = base.id)
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
$$;

-- ---------------------------------------------------------------------------
-- Professional reads shared records (logged)
-- ---------------------------------------------------------------------------
create or replace function public.specialist_shared_records(p_share uuid, p_type text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.child_record_shares;
  v_from timestamptz;
  v_child public.child_profiles;
  out jsonb;
begin
  if not public.specialist_share_active(p_share) then raise exception 'SHARE_NOT_ACTIVE'; end if;
  select * into s from public.child_record_shares where id = p_share;
  if not exists (select 1 from public.shared_record_permissions p where p.share_id = p_share and p.record_type = p_type) then
    raise exception 'RECORD_TYPE_NOT_SHARED';
  end if;
  v_from := s.records_from::timestamptz;
  select * into v_child from public.child_profiles where id = s.child_id;

  insert into public.professional_access_logs (share_id, specialist_id, actor_id, child_id, record_type, action)
  values (p_share, s.specialist_id, auth.uid(), s.child_id, p_type, 'view');
  perform set_config('littlesteps.internal', 'on', true);
  update public.child_record_shares set last_accessed_at = now() where id = p_share;
  perform set_config('littlesteps.internal', '', true);

  if p_type = 'profile_summary' then
    out := jsonb_build_object(
      'label', s.child_label,
      'age_months', (extract(year from age(current_date, v_child.birthday)) * 12 + extract(month from age(current_date, v_child.birthday)))::int,
      'developmental_history', v_child.developmental_history,
      'reported_diagnosis', v_child.reported_diagnosis,
      'communication_abilities', v_child.communication_abilities,
      'developmental_goals', v_child.developmental_goals,
      'current_therapies', v_child.current_therapies);
  elsif p_type = 'milestones' then
    out := jsonb_build_object(
      'milestones', coalesce((select jsonb_agg(jsonb_build_object('title', m.title, 'category', m.category, 'status', m.status,
          'first_observed', m.first_observed, 'assistance_level', m.assistance_level, 'notes', m.notes, 'updated_at', m.updated_at) order by m.category, m.title)
        from public.developmental_milestones m where m.child_id = s.child_id), '[]'),
      'history', coalesce((select jsonb_agg(jsonb_build_object('milestone', m.title, 'status', o.status, 'previous_status', o.previous_status,
          'observed_on', o.observed_on, 'notes', o.notes, 'source', o.source) order by o.observed_on desc)
        from (select * from public.milestone_observations where child_id = s.child_id and observed_on >= s.records_from order by observed_on desc limit 300) o
        join public.developmental_milestones m on m.id = o.milestone_id), '[]'));
  elsif p_type = 'speech' then
    out := jsonb_build_object(
      'communication', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'description', r.description, 'context', r.context,
          'observed_at', r.observed_at, 'successful', r.successful, 'notes', r.notes) order by r.observed_at desc)
        from (select * from public.communication_records where child_id = s.child_id and observed_at >= v_from order by observed_at desc limit 300) r), '[]'),
      'vocabulary', coalesce((select jsonb_agg(jsonb_build_object('word', r.word, 'language', r.language, 'word_type', r.word_type,
          'mode', r.mode, 'first_used', r.first_used) order by r.first_used desc)
        from (select * from public.vocabulary_records where child_id = s.child_id order by first_used desc limit 500) r), '[]'));
  elsif p_type = 'sensory' then
    out := jsonb_build_object(
      'profile', coalesce((select jsonb_agg(jsonb_build_object('sense', r.sense, 'response', r.response, 'description', r.description,
          'intensity', r.intensity, 'notes', r.notes) order by r.sense)
        from public.sensory_profiles r where r.child_id = s.child_id), '[]'),
      'observations', coalesce((select jsonb_agg(jsonb_build_object('sense', r.sense, 'observed_at', r.observed_at, 'situation', r.situation,
          'child_response', r.child_response, 'what_helped', r.what_helped) order by r.observed_at desc)
        from (select * from public.sensory_observations where child_id = s.child_id and observed_at >= v_from order by observed_at desc limit 300) r), '[]'));
  elsif p_type = 'feeding' then
    out := jsonb_build_object(
      'foods', coalesce((select jsonb_agg(jsonb_build_object('food', r.food_name, 'preference', r.preference, 'texture', r.texture, 'notes', r.notes) order by r.preference, r.food_name)
        from public.food_records r where r.child_id = s.child_id), '[]'),
      'meals', coalesce((select jsonb_agg(jsonb_build_object('meal_type', r.meal_type, 'occurred_at', r.occurred_at, 'offered', r.foods_offered,
          'accepted', r.foods_accepted, 'refused', r.foods_refused, 'new_foods', r.new_foods, 'independence', r.independence, 'notes', r.notes) order by r.occurred_at desc)
        from (select * from public.feeding_observations where child_id = s.child_id and occurred_at >= v_from order by occurred_at desc limit 300) r), '[]'));
  elsif p_type = 'behavior' then
    out := jsonb_build_object('events', coalesce((select jsonb_agg(jsonb_build_object('type', r.behavior_type, 'occurred_at', r.occurred_at,
          'duration_min', r.duration_min, 'intensity', r.intensity, 'possible_triggers', r.possible_triggers, 'environment', r.environment,
          'what_helped', r.what_helped, 'recovery', r.recovery, 'uncertain', r.uncertain) order by r.occurred_at desc)
        from (select * from public.behavior_events where child_id = s.child_id and occurred_at >= v_from order by occurred_at desc limit 300) r), '[]'));
  elsif p_type = 'abc' then
    out := jsonb_build_object('abc', coalesce((select jsonb_agg(jsonb_build_object('occurred_at', e.occurred_at, 'antecedent', a.antecedent,
          'behavior', a.behavior, 'consequence', a.consequence, 'uncertain', a.uncertain) order by e.occurred_at desc)
        from public.abc_observations a join public.behavior_events e on e.id = a.behavior_event_id
        where a.child_id = s.child_id and e.occurred_at >= v_from), '[]'));
  elsif p_type = 'sleep' then
    out := jsonb_build_object('sleep', coalesce((select jsonb_agg(jsonb_build_object('type', r.sleep_type, 'start_at', r.start_at, 'end_at', r.end_at,
          'night_wakings', r.night_wakings, 'quality', r.quality, 'notes', r.notes) order by r.start_at desc)
        from (select * from public.sleep_records where child_id = s.child_id and start_at >= v_from order by start_at desc limit 300) r), '[]'));
  elsif p_type = 'therapy' then
    out := jsonb_build_object(
      'therapies', coalesce((select jsonb_agg(jsonb_build_object('type', r.therapy_type, 'therapist', r.therapist_name, 'organization', r.organization,
          'goals', r.goals, 'active', r.active)) from public.therapy_profiles r where r.child_id = s.child_id), '[]'),
      'sessions', coalesce((select jsonb_agg(jsonb_build_object('date', r.session_date, 'goals_worked_on', r.goals_worked_on, 'summary', r.summary,
          'home_activities', r.home_activities, 'progress_notes', r.progress_notes, 'source', r.source) order by r.session_date desc)
        from (select * from public.therapy_sessions where child_id = s.child_id and session_date >= s.records_from order by session_date desc limit 300) r), '[]'));
  elsif p_type = 'reports' then
    out := jsonb_build_object('reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'type', r.report_type, 'start_date', r.start_date,
          'end_date', r.end_date, 'created_at', r.created_at, 'summary', r.summary) order by r.created_at desc)
        from public.reports r where r.child_id = s.child_id and r.created_at >= v_from), '[]'));
  elsif p_type = 'development_guide' then
    out := jsonb_build_object('summaries', coalesce((select jsonb_agg(jsonb_build_object('updated_at', o.updated_at, 'summary', o.summary,
          'parent_notes', o.parent_notes) order by o.updated_at desc)
        from public.observation_summaries o where o.child_id = s.child_id and o.updated_at >= v_from), '[]'));
  elsif p_type = 'referrals' then
    out := jsonb_build_object('documents', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'file_name', d.file_name,
          'created_at', d.created_at) order by d.created_at desc)
        from public.uploaded_documents d where d.child_id = s.child_id and d.category = 'referral' and d.created_at >= v_from), '[]'));
  else
    raise exception 'RECORD_TYPE_NOT_SHARED';
  end if;
  return out;
end $$;

-- Storage access for shared referral documents and request attachments.
create or replace function public.specialist_can_read_object(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.uploaded_documents d
      join public.child_record_shares s on s.child_id = d.child_id
      join public.shared_record_permissions p on p.share_id = s.id and p.record_type = 'referrals'
      where d.storage_path = p_name and d.category = 'referral' and d.created_at >= s.records_from::timestamptz
        and public.specialist_share_active(s.id))
    or exists (
      select 1 from public.appointment_requests r
      join public.uploaded_documents d on d.id = r.referral_document_id
      join public.specialists sp on sp.id = r.specialist_id
      where d.storage_path = p_name and r.channel = 'in_app' and r.status in ('sent', 'seen', 'confirmed')
        and sp.user_id = auth.uid()));
$$;

-- Returns the storage path the professional may open (and logs it).
create or replace function public.specialist_open_document(p_share uuid, p_request uuid, p_document uuid)
returns text language plpgsql security definer set search_path = public as $$
declare d public.uploaded_documents; v_specialist uuid;
begin
  select * into d from public.uploaded_documents where id = p_document;
  if not found or not public.specialist_can_read_object(d.storage_path) then raise exception 'Forbidden'; end if;
  if p_share is not null then
    select specialist_id into v_specialist from public.child_record_shares where id = p_share and child_id = d.child_id;
  elsif p_request is not null then
    select specialist_id into v_specialist from public.appointment_requests where id = p_request and referral_document_id = d.id;
  end if;
  if v_specialist is null then raise exception 'Forbidden'; end if;
  insert into public.professional_access_logs (share_id, request_id, specialist_id, actor_id, child_id, record_type, action)
  values (p_share, p_request, v_specialist, auth.uid(), d.child_id, 'referrals', 'open_document');
  return d.storage_path;
end $$;

-- ---------------------------------------------------------------------------
-- Timestamps & audit
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['specialist_categories', 'specialists', 'specialist_credentials', 'specialist_clinics', 'clinic_locations',
    'specialist_services', 'specialist_availability', 'appointment_requests', 'consultation_records', 'child_record_shares', 'professional_notes'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
create trigger audit_specialists after insert or update or delete on public.specialists for each row execute function public.audit_trigger();
create trigger audit_specialist_credentials after insert or update or delete on public.specialist_credentials for each row execute function public.audit_trigger();
create trigger audit_child_record_shares after insert or update or delete on public.child_record_shares for each row execute function public.audit_trigger();
create trigger audit_shared_record_permissions after insert or delete on public.shared_record_permissions for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.specialist_categories enable row level security;
alter table public.specialists enable row level security;
alter table public.specialist_credentials enable row level security;
alter table public.specialist_verifications enable row level security;
alter table public.specialist_clinics enable row level security;
alter table public.clinic_locations enable row level security;
alter table public.specialist_services enable row level security;
alter table public.specialist_availability enable row level security;
alter table public.specialist_favorites enable row level security;
alter table public.appointment_requests enable row level security;
alter table public.consultation_records enable row level security;
alter table public.child_record_shares enable row level security;
alter table public.shared_record_permissions enable row level security;
alter table public.professional_notes enable row level security;
alter table public.professional_access_logs enable row level security;

create policy specialist_categories_select on public.specialist_categories for select to authenticated using (true);
create policy specialist_categories_admin on public.specialist_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy specialists_select on public.specialists for select to authenticated using (public.specialist_can_view(id));
create policy specialists_insert on public.specialists for insert to authenticated
  with check (user_id = auth.uid() or public.is_admin());
create policy specialists_update on public.specialists for update to authenticated
  using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy specialists_delete on public.specialists for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- Credentials: the professional and administrators only (the public uses specialist_public_credentials).
create policy specialist_credentials_select on public.specialist_credentials for select to authenticated
  using (public.specialist_owner(specialist_id) or public.is_admin());
create policy specialist_credentials_insert on public.specialist_credentials for insert to authenticated
  with check (public.specialist_owner(specialist_id) or public.is_admin());
create policy specialist_credentials_update on public.specialist_credentials for update to authenticated
  using (public.specialist_owner(specialist_id) or public.is_admin()) with check (public.specialist_owner(specialist_id) or public.is_admin());
create policy specialist_credentials_delete on public.specialist_credentials for delete to authenticated
  using ((public.specialist_owner(specialist_id) and status <> 'verified') or public.is_admin());

create policy specialist_verifications_select on public.specialist_verifications for select to authenticated
  using (public.specialist_owner(specialist_id) or public.is_admin());

do $$
declare t text;
begin
  foreach t in array array['specialist_clinics', 'clinic_locations', 'specialist_services', 'specialist_availability'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.specialist_can_view(specialist_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.specialist_owner(specialist_id) or public.is_admin())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.specialist_owner(specialist_id) or public.is_admin()) with check (public.specialist_owner(specialist_id) or public.is_admin())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.specialist_owner(specialist_id) or public.is_admin())', t || '_delete', t);
  end loop;
end $$;

create policy specialist_favorites_all on public.specialist_favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.specialist_listed(specialist_id));

create policy appointment_requests_select on public.appointment_requests for select to authenticated
  using (parent_id = auth.uid() or public.has_child_access(child_id, 'therapy', false)
         or (channel = 'in_app' and public.specialist_owner(specialist_id)));
create policy appointment_requests_insert on public.appointment_requests for insert to authenticated
  with check (parent_id = auth.uid() and public.has_child_access(child_id, 'therapy', true));
create policy appointment_requests_update on public.appointment_requests for update to authenticated
  using (parent_id = auth.uid() or (channel = 'in_app' and public.specialist_owner(specialist_id)))
  with check (parent_id = auth.uid() or (channel = 'in_app' and public.specialist_owner(specialist_id)));
create policy appointment_requests_delete on public.appointment_requests for delete to authenticated
  using (parent_id = auth.uid() and status in ('cancelled', 'declined', 'contacted'));

create policy consultation_records_select on public.consultation_records for select to authenticated using (public.has_child_access(child_id, 'therapy', false));
create policy consultation_records_insert on public.consultation_records for insert to authenticated with check (public.has_child_access(child_id, 'therapy', true));
create policy consultation_records_update on public.consultation_records for update to authenticated
  using (public.has_child_access(child_id, 'therapy', true)) with check (public.has_child_access(child_id, 'therapy', true));
create policy consultation_records_delete on public.consultation_records for delete to authenticated using (public.has_child_access(child_id, 'therapy', true));

-- Shares: the parent who owns the child manages them; the professional can see
-- the share (label, dates, ticked types) but not change it.
create policy child_record_shares_select on public.child_record_shares for select to authenticated
  using (public.is_child_owner(child_id) or public.specialist_owner(specialist_id));
create policy child_record_shares_insert on public.child_record_shares for insert to authenticated
  with check (owner_id = auth.uid() and public.is_child_owner(child_id));
create policy child_record_shares_update on public.child_record_shares for update to authenticated
  using (public.is_child_owner(child_id)) with check (public.is_child_owner(child_id));
create policy child_record_shares_delete on public.child_record_shares for delete to authenticated
  using (public.is_child_owner(child_id) and status = 'revoked');

create or replace function public.share_owner(p_share uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.child_record_shares s join public.child_profiles c on c.id = s.child_id
                 where s.id = p_share and c.owner_id = auth.uid() and s.status = 'active');
$$;
create or replace function public.share_specialist(p_share uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.child_record_shares s where s.id = p_share and public.specialist_owner(s.specialist_id));
$$;

create policy shared_record_permissions_select on public.shared_record_permissions for select to authenticated
  using (public.share_owner(share_id) or public.share_specialist(share_id)
         or exists (select 1 from public.child_record_shares s where s.id = share_id and public.is_child_owner(s.child_id)));
create policy shared_record_permissions_insert on public.shared_record_permissions for insert to authenticated with check (public.share_owner(share_id));
create policy shared_record_permissions_delete on public.shared_record_permissions for delete to authenticated using (public.share_owner(share_id));

create policy professional_notes_select on public.professional_notes for select to authenticated
  using (author_id = auth.uid() or (shared_with_parent and public.is_child_owner(child_id)));
create policy professional_notes_insert on public.professional_notes for insert to authenticated
  with check (author_id = auth.uid() and public.specialist_share_active(share_id));
create policy professional_notes_update on public.professional_notes for update to authenticated
  using (author_id = auth.uid() and public.specialist_share_active(share_id)) with check (author_id = auth.uid());
create policy professional_notes_delete on public.professional_notes for delete to authenticated
  using (author_id = auth.uid() and public.specialist_share_active(share_id));

create policy professional_access_logs_select on public.professional_access_logs for select to authenticated
  using (public.is_child_owner(child_id) or actor_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('specialist-photos', 'specialist-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('specialist-credentials', 'specialist-credentials', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy specialist_photos_select on storage.objects for select to authenticated using (
  bucket_id = 'specialist-photos' and public.specialist_can_view(public.try_uuid((storage.foldername(name))[1])));
create policy specialist_photos_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'specialist-photos' and (public.specialist_owner(public.try_uuid((storage.foldername(name))[1])) or public.is_admin()));
create policy specialist_photos_delete on storage.objects for delete to authenticated using (
  bucket_id = 'specialist-photos' and (public.specialist_owner(public.try_uuid((storage.foldername(name))[1])) or public.is_admin()));

create policy specialist_credentials_obj_select on storage.objects for select to authenticated using (
  bucket_id = 'specialist-credentials' and (public.specialist_owner(public.try_uuid((storage.foldername(name))[1])) or public.is_admin()));
create policy specialist_credentials_obj_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'specialist-credentials' and (public.specialist_owner(public.try_uuid((storage.foldername(name))[1])) or public.is_admin()));
create policy specialist_credentials_obj_delete on storage.objects for delete to authenticated using (
  bucket_id = 'specialist-credentials' and (public.specialist_owner(public.try_uuid((storage.foldername(name))[1])) or public.is_admin()));

-- Professionals may open only referral documents a parent explicitly shared.
create policy child_media_specialist_select on storage.objects for select to authenticated using (
  bucket_id = 'child-media' and public.specialist_can_read_object(name));

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function
  public.guard_specialist(), public.guard_specialist_credential(), public.guard_specialist_detail(),
  public.clinic_location_changed(), public.guard_appointment_request(), public.after_appointment_request(),
  public.guard_record_share(), public.guard_professional_note(), public.log_professional_note(),
  public.guard_consultation_record()
from public, anon, authenticated;

revoke execute on function
  public.ph_region_valid(text), public.specialist_listed(uuid), public.specialist_owner(uuid), public.specialist_can_view(uuid),
  public.specialist_share_active(uuid), public.specialist_submit(uuid),
  public.specialist_review_credential(uuid, text, text, text), public.specialist_review_listing(uuid, text, text),
  public.specialist_verify_detail(text, uuid, boolean, text), public.specialist_check_expiry(),
  public.specialist_public_credentials(uuid),
  public.specialist_search(text, text, text, text, text, boolean, boolean, text, boolean, numeric, numeric, int, int),
  public.specialist_shared_records(uuid, text), public.specialist_can_read_object(text),
  public.specialist_open_document(uuid, uuid, uuid), public.share_owner(uuid), public.share_specialist(uuid)
from public, anon;

grant execute on function
  public.ph_region_valid(text), public.specialist_listed(uuid), public.specialist_owner(uuid), public.specialist_can_view(uuid),
  public.specialist_share_active(uuid), public.specialist_submit(uuid),
  public.specialist_review_credential(uuid, text, text, text), public.specialist_review_listing(uuid, text, text),
  public.specialist_verify_detail(text, uuid, boolean, text), public.specialist_check_expiry(),
  public.specialist_public_credentials(uuid),
  public.specialist_search(text, text, text, text, text, boolean, boolean, text, boolean, numeric, numeric, int, int),
  public.specialist_shared_records(uuid, text), public.specialist_can_read_object(text),
  public.specialist_open_document(uuid, uuid, uuid), public.share_owner(uuid), public.share_specialist(uuid)
to authenticated;
