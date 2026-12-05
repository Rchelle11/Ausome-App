-- LittleSteps security: access helpers, Row Level Security, auditing, limits, RPCs.

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so policies can consult other tables
-- without recursive RLS evaluation)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = auth.uid() and u.app_role = 'admin' and not u.disabled);
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = auth.uid() and u.app_role in ('admin', 'reviewer') and not u.disabled);
$$;

-- Owner always has full access. Caregivers/therapists/support staff only via an
-- active, unexpired, non-revoked grant, optionally limited to specific areas.
create or replace function public.has_child_access(p_child uuid, p_area text, p_edit boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select
    exists (select 1 from public.child_profiles c where c.id = p_child and c.owner_id = auth.uid())
    or exists (
      select 1 from public.caregiver_permissions cp
      where cp.child_id = p_child
        and cp.user_id = auth.uid()
        and cp.status = 'active'
        and (cp.expires_at is null or cp.expires_at > now())
        and (not p_edit or cp.permission_level = 'edit')
        and (cp.areas is null or p_area = any (cp.areas))
    );
$$;

create or replace function public.is_child_owner(p_child uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.child_profiles c where c.id = p_child and c.owner_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- New user bootstrap
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  insert into public.parent_profiles (user_id, display_name, language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1)),
    case when new.raw_user_meta_data ->> 'language' = 'fil' then 'fil' else 'en' end
  )
  on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users cannot change their own role, tier or usage counters; only admins can.
create or replace function public.protect_user_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- internal flag is set only inside trusted security-definer functions (e.g. consume_ai_message)
  if auth.uid() is not null and not public.is_admin()
     and coalesce(current_setting('littlesteps.internal', true), '') <> 'on' then
    if new.app_role is distinct from old.app_role
       or new.subscription_tier is distinct from old.subscription_tier
       or new.disabled is distinct from old.disabled
       or new.ai_messages_used is distinct from old.ai_messages_used then
      raise exception 'Not allowed to change account role, plan or usage';
    end if;
  end if;
  return new;
end $$;
create trigger protect_user_fields before update on public.users
  for each row execute function public.protect_user_fields();

-- ---------------------------------------------------------------------------
-- Subscription limits (enforced in the database, not just the UI)
-- ---------------------------------------------------------------------------
create or replace function public.child_limit_for(p_tier text)
returns int language sql immutable as $$
  select case p_tier when 'premium' then 5 when 'family' then 10 else 1 end;
$$;

create or replace function public.enforce_child_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_tier text;
  v_count int;
begin
  select subscription_tier into v_tier from public.users where id = new.owner_id;
  select count(*) into v_count from public.child_profiles
    where owner_id = new.owner_id and not archived and not is_demo;
  if not new.is_demo and v_count >= public.child_limit_for(coalesce(v_tier, 'free')) then
    raise exception 'CHILD_LIMIT_REACHED: your % plan allows % child profile(s)', coalesce(v_tier, 'free'), public.child_limit_for(coalesce(v_tier, 'free'));
  end if;
  return new;
end $$;
create trigger enforce_child_limit before insert on public.child_profiles
  for each row execute function public.enforce_child_limit();

-- Children cannot be moved to another family by updating owner_id.
create or replace function public.protect_child_owner()
returns trigger language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Child ownership cannot be changed';
  end if;
  return new;
end $$;
create trigger protect_child_owner before update on public.child_profiles
  for each row execute function public.protect_child_owner();

-- ---------------------------------------------------------------------------
-- Audit logging
-- ---------------------------------------------------------------------------
create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb;
  v_child uuid;
begin
  v_row := to_jsonb(coalesce(new, old));
  v_child := case
    when tg_table_name = 'child_profiles' then (v_row ->> 'id')::uuid
    else public.try_uuid(v_row ->> 'child_id') end;
  insert into public.audit_logs (actor_id, action, table_name, record_id, child_id, details)
  values (
    auth.uid(), lower(tg_op), tg_table_name, public.try_uuid(v_row ->> 'id'), v_child,
    case when tg_op = 'UPDATE' then jsonb_build_object('changed', (
      select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_object_keys(to_jsonb(new)) k
      where to_jsonb(new) -> k is distinct from to_jsonb(old) -> k and k <> 'updated_at'))
    else null end
  );
  return coalesce(new, old);
end $$;

create trigger audit_child_profiles after insert or update or delete on public.child_profiles
  for each row execute function public.audit_trigger();
create trigger audit_caregiver_permissions after insert or update or delete on public.caregiver_permissions
  for each row execute function public.audit_trigger();
create trigger audit_users after update on public.users
  for each row execute function public.audit_trigger();
create trigger audit_educational_content after insert or update or delete on public.educational_content
  for each row execute function public.audit_trigger();
create trigger audit_activity_library after insert or update or delete on public.activity_library
  for each row execute function public.audit_trigger();
create trigger audit_content_reviews after insert on public.content_reviews
  for each row execute function public.audit_trigger();

-- Explicit event logging from the app (e.g. admin page views, report exports)
create or replace function public.log_event(p_action text, p_child uuid default null, p_details jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  insert into public.audit_logs (actor_id, action, child_id, details)
  values (auth.uid(), left(p_action, 100), p_child, p_details);
end $$;

-- ---------------------------------------------------------------------------
-- Milestone history: every status change is kept
-- ---------------------------------------------------------------------------
create or replace function public.track_milestone_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.milestone_observations (milestone_id, child_id, status, previous_status, observed_on, assistance_level, notes, created_by)
    values (new.id, new.child_id, new.status,
            case when tg_op = 'UPDATE' then old.status else null end,
            current_date, new.assistance_level,
            case when tg_op = 'INSERT' then 'Milestone added' else 'Status updated' end,
            auth.uid());
  end if;
  return new;
end $$;
create trigger track_milestone_status after insert or update on public.developmental_milestones
  for each row execute function public.track_milestone_status();

-- ---------------------------------------------------------------------------
-- Caregiver invitations
-- ---------------------------------------------------------------------------
create or replace function public.accept_invitation(p_token uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_perm public.caregiver_permissions;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select * into v_perm from public.caregiver_permissions where invite_token = p_token;
  if not found or v_perm.status = 'revoked' then raise exception 'Invitation not found or revoked'; end if;
  if v_perm.expires_at is not null and v_perm.expires_at < now() then raise exception 'Invitation expired'; end if;
  if lower(v_perm.invited_email) <> v_email then
    raise exception 'This invitation was sent to a different email address';
  end if;
  update public.caregiver_permissions
     set user_id = auth.uid(), status = 'active', accepted_at = now()
   where id = v_perm.id;
  return v_perm.child_id;
end $$;

-- Lets an invitee preview an invitation before accepting (no child data beyond first name)
create or replace function public.invitation_preview(p_token uuid)
returns table (child_name text, role text, permission_level text, status text, invited_email text)
language sql stable security definer set search_path = public as $$
  select split_part(c.name, ' ', 1), cp.role, cp.permission_level, cp.status, cp.invited_email
  from public.caregiver_permissions cp join public.child_profiles c on c.id = cp.child_id
  where cp.invite_token = p_token;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPCs (audited)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Forbidden'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.users),
    'users_last_30d', (select count(*) from public.users where created_at > now() - interval '30 days'),
    'children', (select count(*) from public.child_profiles where not is_demo),
    'premium_users', (select count(*) from public.users where subscription_tier <> 'free'),
    'tiers', (select coalesce(jsonb_object_agg(subscription_tier, n), '{}'::jsonb) from (select subscription_tier, count(*) n from public.users group by 1) t),
    'records_last_7d', (
      (select count(*) from public.daily_journals where created_at > now() - interval '7 days') +
      (select count(*) from public.behavior_events where created_at > now() - interval '7 days') +
      (select count(*) from public.feeding_observations where created_at > now() - interval '7 days') +
      (select count(*) from public.milestone_observations where created_at > now() - interval '7 days')),
    'ai_conversations', (select count(*) from public.ai_conversations),
    'errors_last_7d', (select count(*) from public.app_errors where created_at > now() - interval '7 days'),
    'content_pending_review', (select count(*) from public.educational_content where review_status in ('unreviewed', 'in_review')),
    'activities_pending_review', (select count(*) from public.activity_library where owner_id is null and review_status in ('unreviewed', 'in_review'))
  );
end $$;

create or replace function public.admin_set_user(p_user uuid, p_role text, p_tier text, p_disabled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'Admins cannot remove their own admin role'; end if;
  update public.users set app_role = p_role, subscription_tier = p_tier, disabled = p_disabled where id = p_user;
end $$;

-- ---------------------------------------------------------------------------
-- AI usage allowance
-- ---------------------------------------------------------------------------
create or replace function public.consume_ai_message()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_user public.users;
  v_limit int;
begin
  perform set_config('littlesteps.internal', 'on', true);
  select * into v_user from public.users where id = auth.uid() for update;
  if not found then raise exception 'Not authenticated'; end if;
  if v_user.ai_usage_period < date_trunc('month', now())::date then
    update public.users set ai_messages_used = 0, ai_usage_period = date_trunc('month', now())::date where id = v_user.id;
    v_user.ai_messages_used := 0;
  end if;
  v_limit := case v_user.subscription_tier when 'free' then 20 when 'premium' then 300 else 600 end;
  if v_user.ai_messages_used >= v_limit then
    perform set_config('littlesteps.internal', '', true);
    raise exception 'AI_LIMIT_REACHED';
  end if;
  update public.users set ai_messages_used = ai_messages_used + 1 where id = v_user.id;
  perform set_config('littlesteps.internal', '', true);
  return v_limit - v_user.ai_messages_used - 1;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
create policy users_select on public.users for select using (id = auth.uid() or public.is_staff());
create policy users_update_admin on public.users for update using (public.is_admin()) with check (public.is_admin());

alter table public.parent_profiles enable row level security;
create policy parent_profiles_select on public.parent_profiles for select using (user_id = auth.uid() or public.is_admin());
create policy parent_profiles_update on public.parent_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.child_profiles enable row level security;
-- owner_id check first so INSERT ... RETURNING works (the helper cannot see the new row yet)
create policy child_select on public.child_profiles for select using (owner_id = auth.uid() or public.has_child_access(id, 'profile', false));
create policy child_insert on public.child_profiles for insert with check (owner_id = auth.uid());
create policy child_update on public.child_profiles for update using (owner_id = auth.uid() or public.has_child_access(id, 'profile', true)) with check (owner_id = auth.uid() or public.has_child_access(id, 'profile', true));
create policy child_delete on public.child_profiles for delete using (owner_id = auth.uid());

alter table public.caregiver_permissions enable row level security;
create policy cp_select on public.caregiver_permissions for select using (public.is_child_owner(child_id) or user_id = auth.uid());
create policy cp_insert on public.caregiver_permissions for insert with check (public.is_child_owner(child_id) and invited_by = auth.uid() and status = 'pending' and user_id is null);
create policy cp_update on public.caregiver_permissions for update using (public.is_child_owner(child_id)) with check (public.is_child_owner(child_id));
-- the grantee may revoke their own access
create policy cp_update_self on public.caregiver_permissions for update using (user_id = auth.uid()) with check (user_id = auth.uid() and status = 'revoked');
create policy cp_delete on public.caregiver_permissions for delete using (public.is_child_owner(child_id));

-- Child-scoped tables: one access "area" per table
do $$
declare
  r record;
begin
  for r in select * from (values
    ('child_preferences', 'profile'),
    ('child_medical_records', 'health'),
    ('developmental_milestones', 'milestones'),
    ('milestone_observations', 'milestones'),
    ('communication_records', 'communication'),
    ('vocabulary_records', 'communication'),
    ('sensory_profiles', 'sensory'),
    ('sensory_observations', 'sensory'),
    ('food_records', 'feeding'),
    ('feeding_observations', 'feeding'),
    ('daily_journals', 'journal'),
    ('behavior_events', 'behavior'),
    ('abc_observations', 'behavior'),
    ('calming_strategies', 'behavior'),
    ('emotion_records', 'emotions'),
    ('activity_completions', 'activities'),
    ('daily_routines', 'routines'),
    ('routine_tasks', 'routines'),
    ('routine_logs', 'routines'),
    ('daily_living_records', 'daily_living'),
    ('sleep_records', 'sleep'),
    ('health_records', 'health'),
    ('medication_records', 'health'),
    ('therapy_profiles', 'therapy'),
    ('therapy_sessions', 'therapy'),
    ('appointments', 'therapy'),
    ('uploaded_documents', 'media'),
    ('reports', 'reports')
  ) as t(tbl, area)
  loop
    execute format('alter table public.%I enable row level security', r.tbl);
    execute format('create policy %I on public.%I for select using (public.has_child_access(child_id, %L, false))', r.tbl || '_select', r.tbl, r.area);
    execute format('create policy %I on public.%I for insert with check (public.has_child_access(child_id, %L, true))', r.tbl || '_insert', r.tbl, r.area);
    execute format('create policy %I on public.%I for update using (public.has_child_access(child_id, %L, true)) with check (public.has_child_access(child_id, %L, true))', r.tbl || '_update', r.tbl, r.area, r.area);
    execute format('create policy %I on public.%I for delete using (public.has_child_access(child_id, %L, true))', r.tbl || '_delete', r.tbl, r.area);
  end loop;
end $$;

-- AAC tiles: default board readable by everyone signed in; child boards by access
alter table public.aac_tiles enable row level security;
create policy aac_select on public.aac_tiles for select using (
  (child_id is null and auth.uid() is not null) or public.has_child_access(child_id, 'communication', false));
create policy aac_insert on public.aac_tiles for insert with check (
  (child_id is null and public.is_admin()) or (child_id is not null and public.has_child_access(child_id, 'communication', true)));
create policy aac_update on public.aac_tiles for update using (
  (child_id is null and public.is_admin()) or (child_id is not null and public.has_child_access(child_id, 'communication', true)));
create policy aac_delete on public.aac_tiles for delete using (
  (child_id is null and public.is_admin()) or (child_id is not null and public.has_child_access(child_id, 'communication', true)));

-- Activity library: published global items + your own private items
alter table public.activity_library enable row level security;
create policy activity_select on public.activity_library for select using (
  (owner_id is null and published) or owner_id = auth.uid() or public.is_staff());
create policy activity_insert on public.activity_library for insert with check (
  (owner_id = auth.uid() and review_status = 'unreviewed' and reviewed_by_name is null) or (owner_id is null and public.is_admin()));
create policy activity_update on public.activity_library for update using (
  owner_id = auth.uid() or public.is_staff()) with check (owner_id = auth.uid() or public.is_staff());
create policy activity_delete on public.activity_library for delete using (owner_id = auth.uid() or public.is_admin());

-- Parents cannot mark their own activities as professionally reviewed
create or replace function public.protect_activity_review()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    new.review_status := coalesce(old.review_status, 'unreviewed');
    new.reviewed_by_name := old.reviewed_by_name;
    new.reviewer_credentials := old.reviewer_credentials;
    new.reviewed_at := old.reviewed_at;
    new.owner_id := old.owner_id;
  end if;
  return new;
end $$;
create trigger protect_activity_review before update on public.activity_library
  for each row execute function public.protect_activity_review();

alter table public.educational_content enable row level security;
create policy edu_select on public.educational_content for select using (status = 'published' or public.is_staff());
create policy edu_insert on public.educational_content for insert with check (public.is_admin());
create policy edu_update on public.educational_content for update using (public.is_staff()) with check (public.is_staff());
create policy edu_delete on public.educational_content for delete using (public.is_admin());

alter table public.content_reviews enable row level security;
create policy reviews_select on public.content_reviews for select using (public.is_staff());
create policy reviews_insert on public.content_reviews for insert with check (public.is_staff() and reviewer_id = auth.uid());

alter table public.ai_conversations enable row level security;
create policy ai_select on public.ai_conversations for select using (user_id = auth.uid() and public.has_child_access(child_id, 'assistant', false));
create policy ai_insert on public.ai_conversations for insert with check (user_id = auth.uid() and public.has_child_access(child_id, 'assistant', false));
create policy ai_update on public.ai_conversations for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ai_delete on public.ai_conversations for delete using (user_id = auth.uid());

alter table public.notifications enable row level security;
create policy notif_select on public.notifications for select using (user_id = auth.uid());
create policy notif_insert on public.notifications for insert with check (
  user_id = auth.uid() and (child_id is null or public.has_child_access(child_id, 'profile', false)));
create policy notif_update on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on public.notifications for delete using (user_id = auth.uid());

alter table public.audit_logs enable row level security;
create policy audit_select on public.audit_logs for select using (public.is_admin());
-- no insert/update/delete policies: written only by security definer functions

alter table public.app_errors enable row level security;
create policy errors_insert on public.app_errors for insert with check (user_id is null or user_id = auth.uid());
create policy errors_select on public.app_errors for select using (public.is_admin());

-- Function privileges
revoke all on function public.admin_set_user(uuid, text, text, boolean) from public;
grant execute on function public.admin_set_user(uuid, text, text, boolean) to authenticated;
