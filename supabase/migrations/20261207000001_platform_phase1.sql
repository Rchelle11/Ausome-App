-- Platform expansion, phase 1:
--  * Developmental & neurodevelopmental condition records per child
--    (parent-entered; never assigned by AI; status keeps "diagnosed",
--    "under assessment" and "parent-observed concern" clearly apart).
--  * Professional registration: professional title, registration progress,
--    and an "Additional information required" verification status.
--  * General pediatricians and physical therapists in the directory.

-- ---------------------------------------------------------------------------
-- Conditions
-- ---------------------------------------------------------------------------
create table public.child_diagnosis_profiles (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  condition text not null check (condition in (
    'asd', 'adhd', 'gdd', 'speech_language_delay', 'dld', 'intellectual_disability',
    'learning_disability', 'dcd', 'down_syndrome', 'cerebral_palsy', 'other')),
  other_label text check (char_length(other_label) <= 80),
  info_status text not null check (info_status in ('diagnosed', 'under_assessment', 'parent_concern')),
  assessment_date date check (assessment_date <= current_date),
  professional_name text check (char_length(professional_name) <= 120),
  clinic_name text check (char_length(clinic_name) <= 160),
  notes text check (char_length(notes) <= 2000),
  document_id uuid references public.uploaded_documents(id) on delete set null,
  source text not null default 'parent' check (source in ('parent')),
  created_by uuid default auth.uid() references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (condition <> 'other' or other_label is not null),
  unique nulls not distinct (child_id, condition, other_label)
);
create index child_diagnosis_profiles_child_idx on public.child_diagnosis_profiles(child_id);

create or replace function public.guard_child_diagnosis()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.source := 'parent';
  new.other_label := nullif(btrim(coalesce(new.other_label, '')), '');
  if new.condition <> 'other' then new.other_label := null; end if;
  if new.document_id is not null and not exists (
      select 1 from public.uploaded_documents d where d.id = new.document_id and d.child_id = new.child_id) then
    raise exception 'INVALID_DOCUMENT';
  end if;
  if tg_op = 'UPDATE' then new.child_id := old.child_id; new.created_by := old.created_by; end if;
  return new;
end $$;
create trigger guard_child_diagnosis before insert or update on public.child_diagnosis_profiles
  for each row execute function public.guard_child_diagnosis();
create trigger set_updated_at before update on public.child_diagnosis_profiles
  for each row execute function public.set_updated_at();
create trigger audit_child_diagnosis_profiles after insert or update or delete on public.child_diagnosis_profiles
  for each row execute function public.audit_trigger();

alter table public.child_diagnosis_profiles enable row level security;
create policy child_diagnosis_select on public.child_diagnosis_profiles for select to authenticated
  using (public.has_child_access(child_id, 'profile', false));
create policy child_diagnosis_insert on public.child_diagnosis_profiles for insert to authenticated
  with check (public.has_child_access(child_id, 'profile', true));
create policy child_diagnosis_update on public.child_diagnosis_profiles for update to authenticated
  using (public.has_child_access(child_id, 'profile', true)) with check (public.has_child_access(child_id, 'profile', true));
create policy child_diagnosis_delete on public.child_diagnosis_profiles for delete to authenticated
  using (public.has_child_access(child_id, 'profile', true));

-- Professionals with an active share and the "profile_summary" permission
-- see the parent-reported conditions as part of that summary.
create or replace function public.child_conditions_json(p_child uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('condition', condition, 'other_label', other_label, 'info_status', info_status,
    'assessment_date', assessment_date, 'professional_name', professional_name) order by created_at), '[]')
  from public.child_diagnosis_profiles where child_id = p_child;
$$;
revoke execute on function public.child_conditions_json(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Directory: new professions and statuses
-- ---------------------------------------------------------------------------
alter table public.specialist_categories drop constraint specialist_categories_autism_role_check;
alter table public.specialist_categories add constraint specialist_categories_autism_role_check
  check (autism_role in ('diagnosis', 'assessment', 'screening', 'therapy', 'education'));

update public.specialist_categories set position = position + 1 where position >= 2;
update public.specialist_categories set position = position + 1 where slug in ('behavioral-specialist', 'special-education');
insert into public.specialist_categories (slug, position, emoji, name_en, name_fil, autism_role, scope_en, scope_fil, credential_hint) values
('general-pediatrician', 2, '👩‍⚕️', 'General Pediatrician', 'General Pediatrician', 'screening',
 'A children''s doctor who checks growth, health and development at regular visits, does developmental screening, and refers to specialists when needed. Usually refers to a developmental pediatrician, child neurologist or child psychiatrist for an autism diagnosis.',
 'Doktor ng bata na sumusuri sa paglaki, kalusugan at development sa regular na check-up, gumagawa ng developmental screening, at nagre-refer sa espesyalista kung kailangan. Kadalasang nagre-refer sa developmental pediatrician, child neurologist o child psychiatrist para sa autism diagnosis.',
 'PRC physician licence plus pediatrics specialty training/certification. Verify both separately.'),
('physical-therapist', 8, '🦵', 'Physical Therapist', 'Physical Therapist', 'therapy',
 'Helps children with movement, such as balance, strength, coordination, walking and posture. Does not diagnose autism.',
 'Tumutulong sa galaw ng bata, gaya ng balanse, lakas, koordinasyon, paglakad at tindig. Hindi nagdi-diagnose ng autism.',
 'PRC physical therapist licence. Check pediatric training separately.');

alter table public.specialist_services drop constraint specialist_services_service_check;
alter table public.specialist_services add constraint specialist_services_service_check check (service in (
  'autism_assessment', 'developmental_assessment', 'developmental_screening', 'psychological_assessment', 'consultation',
  'speech_therapy', 'occupational_therapy', 'physical_therapy', 'feeding_therapy', 'sensory_support', 'behavior_support',
  'parent_coaching', 'special_education', 'other'));

-- Screening is for doctors and psychologists; general pediatricians may list
-- screening and consultation but not autism or developmental assessment.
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
    if new.service = 'developmental_screening' and v_role not in ('diagnosis', 'assessment', 'screening') then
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
revoke execute on function public.guard_specialist_detail() from public, anon, authenticated;

alter table public.specialists drop constraint specialists_status_check;
alter table public.specialists add constraint specialists_status_check
  check (status in ('draft', 'pending', 'under_review', 'needs_info', 'verified', 'rejected', 'expired', 'suspended'));
alter table public.specialists
  add column professional_title text check (char_length(professional_title) <= 80),
  add column registration_step int not null default 1 check (registration_step between 1 and 5);

alter table public.specialist_verifications drop constraint specialist_verifications_status_check;
alter table public.specialist_verifications add constraint specialist_verifications_status_check
  check (status in ('pending', 'under_review', 'needs_info', 'verified', 'rejected', 'expired', 'suspended', 'cleared'));

create or replace function public.specialist_submit(p_specialist uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.specialists;
begin
  select * into v from public.specialists where id = p_specialist;
  if not found or v.user_id is distinct from auth.uid() then raise exception 'Forbidden'; end if;
  if v.status not in ('draft', 'rejected', 'expired', 'under_review', 'needs_info') then raise exception 'ALREADY_SUBMITTED'; end if;
  if not exists (select 1 from public.specialist_credentials c where c.specialist_id = p_specialist and c.is_primary) then
    raise exception 'PRIMARY_CREDENTIAL_REQUIRED';
  end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.specialists set status = 'pending', status_note = null, registration_step = 5 where id = p_specialist;
  insert into public.specialist_verifications (specialist_id, kind, status, notes) values (p_specialist, 'submission', 'pending', 'Submitted for verification');
  perform set_config('littlesteps.internal', '', true);
  insert into public.notifications (user_id, kind, title, body)
  select u.id, 'system', 'New professional application', v.full_name || ' submitted a listing for verification.'
  from public.users u where u.app_role = 'admin';
end $$;

create or replace function public.specialist_review_listing(p_specialist uuid, p_status text, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v public.specialists;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  select * into v from public.specialists where id = p_specialist;
  if not found then raise exception 'Not found'; end if;
  if v.user_id = auth.uid() then raise exception 'CANNOT_REVIEW_OWN'; end if;
  if p_status not in ('under_review', 'needs_info', 'verified', 'rejected', 'suspended') then raise exception 'INVALID_STATUS'; end if;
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
        when 'needs_info' then 'More information needed for your listing'
        when 'suspended' then 'Your listing is paused' else 'Your listing is under review' end, p_notes);
  end if;
  perform set_config('littlesteps.internal', '', true);
end $$;

-- Professionals may save their registration step (status fields stay locked by guard_specialist).
revoke execute on function public.specialist_submit(uuid), public.specialist_review_listing(uuid, text, text) from public, anon;
grant execute on function public.specialist_submit(uuid), public.specialist_review_listing(uuid, text, text) to authenticated;

-- Shared profile summary includes the parent-entered condition records.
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
      'current_therapies', v_child.current_therapies,
      'conditions', public.child_conditions_json(s.child_id));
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
revoke execute on function public.specialist_shared_records(uuid, text) from public, anon;
grant execute on function public.specialist_shared_records(uuid, text) to authenticated;
