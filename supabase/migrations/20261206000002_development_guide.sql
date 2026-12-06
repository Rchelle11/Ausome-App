-- Understanding My Child's Development: educational guide, age-aware parent
-- observation guide and parent-friendly summaries.
--
-- Safety: this module is educational. Nothing here scores, ranks or labels a
-- child. The observation guide stores the parent's own answers; summaries are
-- organised from those answers by fixed rules (no percentages, no risk scores,
-- no diagnostic labels). Content is marked as awaiting professional review
-- until a qualified reviewer signs it off in content_review_records.

-- ---------------------------------------------------------------------------
-- Shared internal flag (used by definer functions to pass guard triggers)
-- ---------------------------------------------------------------------------
create or replace function public.app_internal()
returns boolean language sql stable set search_path = public as $$
  select auth.uid() is null or coalesce(current_setting('littlesteps.internal', true), '') = 'on';
$$;

-- ---------------------------------------------------------------------------
-- Reference sources
-- ---------------------------------------------------------------------------
create table public.developmental_resources (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9-]{2,60}$'),
  title text not null check (char_length(title) between 3 and 300),
  publisher text not null check (char_length(publisher) between 2 and 200),
  year int check (year between 1990 and 2100),
  citation text check (char_length(citation) <= 600),
  url text check (url is null or url ~* '^https://'),
  resource_type text not null default 'website' check (resource_type in ('guideline', 'article', 'website', 'tool')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Educational content: lessons, age guides, sign cards, "when to seek help"
-- body = {"en": {...}, "fil": {...}} with a fixed shape per section.
-- ---------------------------------------------------------------------------
create table public.developmental_guide_content (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  section text not null check (section in ('lesson', 'age_guide', 'sign_card', 'seek_help')),
  position int not null default 0,
  emoji text not null default '🌱',
  title_en text not null check (char_length(title_en) between 2 and 160),
  title_fil text not null check (char_length(title_fil) between 2 and 160),
  summary_en text not null default '',
  summary_fil text not null default '',
  body jsonb not null default '{}'::jsonb check (jsonb_typeof(body) = 'object'),
  age_min_months int check (age_min_months between 0 and 96),
  age_max_months int check (age_max_months between 0 and 96),
  source_keys text[] not null default '{}',
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  review_status text not null default 'unreviewed'
    check (review_status in ('unreviewed', 'in_review', 'approved', 'changes_requested')),
  reviewer_name text,
  reviewer_credentials text,
  last_reviewed date,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (age_min_months is null or age_max_months is null or age_max_months > age_min_months)
);
create index developmental_guide_content_section_idx on public.developmental_guide_content(section, position);

-- ---------------------------------------------------------------------------
-- Observation guide questions (age-aware)
--   kind 'skill'      : "yes, consistently" means the parent sees this skill
--   kind 'difference' : describes something the parent may notice (not a skill)
--   kind 'regression' : loss of skills — always prompts timely professional advice
-- ---------------------------------------------------------------------------
create table public.developmental_guide_questions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,60}$'),
  domain text not null check (domain in (
    'communication', 'social', 'gestures', 'play', 'repetitive', 'routines', 'sensory', 'emotional', 'regression')),
  kind text not null check (kind in ('skill', 'difference', 'regression')),
  text_en text not null check (char_length(text_en) between 5 and 300),
  text_fil text not null check (char_length(text_fil) between 5 and 300),
  help_en text not null default '',
  help_fil text not null default '',
  min_age_months int not null default 0 check (min_age_months between 0 and 96),
  max_age_months int not null default 96 check (max_age_months between 1 and 96),
  position int not null default 0,
  active boolean not null default true,
  source_keys text[] not null default '{}',
  review_status text not null default 'unreviewed'
    check (review_status in ('unreviewed', 'in_review', 'approved', 'changes_requested')),
  reviewer_name text,
  reviewer_credentials text,
  last_reviewed date,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_age_months > min_age_months)
);
create index developmental_guide_questions_age_idx on public.developmental_guide_questions(active, min_age_months, max_age_months);

-- ---------------------------------------------------------------------------
-- A parent's observation session for one child
-- ---------------------------------------------------------------------------
create table public.parent_observation_sessions (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  child_age_months int not null check (child_age_months between 0 and 120),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  completed_at timestamptz,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, child_id)
);
create index parent_observation_sessions_child_idx on public.parent_observation_sessions(child_id, created_at desc);

create table public.parent_observation_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  child_id uuid not null,
  question_id uuid not null references public.developmental_guide_questions(id) on delete cascade,
  answer text not null check (answer in ('consistently', 'sometimes', 'not_yet', 'not_sure', 'not_applicable')),
  notes text check (char_length(notes) <= 1000),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, question_id),
  foreign key (session_id, child_id) references public.parent_observation_sessions(id, child_id) on delete cascade
);
create index parent_observation_answers_session_idx on public.parent_observation_answers(session_id);

-- Summary organised from the parent's answers by fixed rules. Shape:
-- {"developing":[{key,domain,text}], "observe":[{key,domain,text,answer}], "notes":[{text,note}],
--  "topics":[...], "next_steps":[...], "regression": bool, "answered": int, "total": int}
create table public.observation_summaries (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique,
  child_id uuid not null,
  summary jsonb not null check (jsonb_typeof(summary) = 'object'),
  parent_notes text check (char_length(parent_notes) <= 3000),
  generated_by text not null default 'rules' check (generated_by in ('rules')),
  language text not null default 'en' check (language in ('en', 'fil')),
  version int not null default 1,
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, child_id) references public.parent_observation_sessions(id, child_id) on delete cascade
);
create index observation_summaries_child_idx on public.observation_summaries(child_id, updated_at desc);

-- The summary may never carry scores, percentages or labels: reject any key
-- outside the fixed shape.
create or replace function public.guard_observation_summary()
returns trigger language plpgsql set search_path = public as $$
declare k text;
begin
  for k in select jsonb_object_keys(new.summary) loop
    if k not in ('developing', 'observe', 'notes', 'topics', 'next_steps', 'regression', 'answered', 'total', 'age_months', 'age_band') then
      raise exception 'SUMMARY_FIELD_NOT_ALLOWED: %', k;
    end if;
  end loop;
  if tg_op = 'UPDATE' then new.version := old.version + 1; end if;
  return new;
end $$;
create trigger guard_observation_summary before insert or update on public.observation_summaries
  for each row execute function public.guard_observation_summary();

-- Answers only belong to an in-progress or completed session of the same child,
-- and only for questions that are active.
create or replace function public.guard_observation_answer()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.developmental_guide_questions q where q.id = new.question_id and q.active) then
    raise exception 'QUESTION_NOT_AVAILABLE';
  end if;
  new.notes := nullif(btrim(coalesce(new.notes, '')), '');
  return new;
end $$;
create trigger guard_observation_answer before insert or update on public.parent_observation_answers
  for each row execute function public.guard_observation_answer();

-- ---------------------------------------------------------------------------
-- Professional review records for guide content and questions
-- ---------------------------------------------------------------------------
create table public.content_review_records (
  id uuid primary key default gen_random_uuid(),
  content_id uuid references public.developmental_guide_content(id) on delete cascade,
  question_id uuid references public.developmental_guide_questions(id) on delete cascade,
  reviewer_id uuid default auth.uid() references public.users(id) on delete set null,
  reviewer_name text not null check (char_length(reviewer_name) between 3 and 120),
  reviewer_credentials text not null check (char_length(reviewer_credentials) between 2 and 200),
  decision text not null check (decision in ('approved', 'changes_requested', 'comment')),
  comments text check (char_length(comments) <= 3000),
  content_version int,
  reviewed_on date not null default current_date check (reviewed_on <= current_date),
  created_at timestamptz not null default now(),
  check ((content_id is not null) <> (question_id is not null))
);
create index content_review_records_content_idx on public.content_review_records(content_id, created_at desc);
create index content_review_records_question_idx on public.content_review_records(question_id, created_at desc);

create or replace function public.apply_content_review()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_status text;
begin
  if new.decision = 'comment' then return new; end if;
  v_status := case when new.decision = 'approved' then 'approved' else 'changes_requested' end;
  if new.content_id is not null then
    new.content_version := (select version from public.developmental_guide_content where id = new.content_id);
    update public.developmental_guide_content set review_status = v_status,
      reviewer_name = case when v_status = 'approved' then new.reviewer_name else reviewer_name end,
      reviewer_credentials = case when v_status = 'approved' then new.reviewer_credentials else reviewer_credentials end,
      last_reviewed = case when v_status = 'approved' then new.reviewed_on else last_reviewed end
    where id = new.content_id;
  else
    new.content_version := (select version from public.developmental_guide_questions where id = new.question_id);
    update public.developmental_guide_questions set review_status = v_status,
      reviewer_name = case when v_status = 'approved' then new.reviewer_name else reviewer_name end,
      reviewer_credentials = case when v_status = 'approved' then new.reviewer_credentials else reviewer_credentials end,
      last_reviewed = case when v_status = 'approved' then new.reviewed_on else last_reviewed end
    where id = new.question_id;
  end if;
  return new;
end $$;
create trigger apply_content_review before insert on public.content_review_records
  for each row execute function public.apply_content_review();

-- Editing approved text sends it back for review and bumps the version.
create or replace function public.guide_content_versioning()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.body is distinct from old.body or new.title_en is distinct from old.title_en or new.title_fil is distinct from old.title_fil
     or new.summary_en is distinct from old.summary_en or new.summary_fil is distinct from old.summary_fil then
    new.version := old.version + 1;
    if new.review_status = old.review_status and old.review_status = 'approved' then new.review_status := 'in_review'; end if;
  end if;
  return new;
end $$;

create or replace function public.guide_question_versioning()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.text_en is distinct from old.text_en or new.text_fil is distinct from old.text_fil
     or new.help_en is distinct from old.help_en or new.help_fil is distinct from old.help_fil
     or new.min_age_months is distinct from old.min_age_months or new.max_age_months is distinct from old.max_age_months then
    new.version := old.version + 1;
    if new.review_status = old.review_status and old.review_status = 'approved' then new.review_status := 'in_review'; end if;
  end if;
  return new;
end $$;
create trigger guide_content_versioning before update on public.developmental_guide_content
  for each row execute function public.guide_content_versioning();
create trigger guide_question_versioning before update on public.developmental_guide_questions
  for each row execute function public.guide_question_versioning();

-- ---------------------------------------------------------------------------
-- Timestamps, audit, RLS
-- ---------------------------------------------------------------------------
create trigger set_updated_at before update on public.developmental_resources for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.developmental_guide_content for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.developmental_guide_questions for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.parent_observation_sessions for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.parent_observation_answers for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.observation_summaries for each row execute function public.set_updated_at();
create trigger audit_guide_content after insert or update or delete on public.developmental_guide_content
  for each row execute function public.audit_trigger();
create trigger audit_guide_questions after insert or update or delete on public.developmental_guide_questions
  for each row execute function public.audit_trigger();
create trigger audit_content_review_records after insert on public.content_review_records
  for each row execute function public.audit_trigger();

alter table public.developmental_resources enable row level security;
alter table public.developmental_guide_content enable row level security;
alter table public.developmental_guide_questions enable row level security;
alter table public.parent_observation_sessions enable row level security;
alter table public.parent_observation_answers enable row level security;
alter table public.observation_summaries enable row level security;
alter table public.content_review_records enable row level security;

create policy dev_resources_select on public.developmental_resources for select to authenticated using (true);
create policy dev_resources_write on public.developmental_resources for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy dev_content_select on public.developmental_guide_content for select to authenticated using (status = 'published' or public.is_staff());
create policy dev_content_insert on public.developmental_guide_content for insert to authenticated with check (public.is_admin());
create policy dev_content_update on public.developmental_guide_content for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy dev_content_delete on public.developmental_guide_content for delete to authenticated using (public.is_admin());

create policy dev_questions_select on public.developmental_guide_questions for select to authenticated using (active or public.is_staff());
create policy dev_questions_insert on public.developmental_guide_questions for insert to authenticated with check (public.is_admin());
create policy dev_questions_update on public.developmental_guide_questions for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy dev_questions_delete on public.developmental_guide_questions for delete to authenticated using (public.is_admin());

-- Child-scoped: the child's owner and caregivers with access to the
-- "milestones" (development) area.
do $$
declare t text;
begin
  foreach t in array array['parent_observation_sessions', 'parent_observation_answers', 'observation_summaries'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.has_child_access(child_id, %L, false))', t || '_select', t, 'milestones');
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_child_access(child_id, %L, true))', t || '_insert', t, 'milestones');
    execute format('create policy %I on public.%I for update to authenticated using (public.has_child_access(child_id, %L, true)) with check (public.has_child_access(child_id, %L, true))', t || '_update', t, 'milestones', 'milestones');
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_child_access(child_id, %L, true))', t || '_delete', t, 'milestones');
  end loop;
end $$;

create policy content_review_records_select on public.content_review_records for select to authenticated using (public.is_staff());
create policy content_review_records_insert on public.content_review_records for insert to authenticated
  with check (public.is_staff() and reviewer_id = auth.uid());

revoke execute on function
  public.guard_observation_summary(),
  public.guard_observation_answer(),
  public.apply_content_review(),
  public.guide_content_versioning(),
  public.guide_question_versioning()
from public, anon, authenticated;
revoke execute on function public.app_internal() from public, anon;
grant execute on function public.app_internal() to authenticated;
