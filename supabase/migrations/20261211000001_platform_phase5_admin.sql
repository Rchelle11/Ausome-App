-- Platform expansion, phase 5: admin analytics, recruitment, support, privacy.
--  * Admin analytics from real counts only (no private child or message content).
--  * Recruitment CRM for professional outreach (admins only).
--  * Founding Professional Program flag (set by admins; professionals are never charged).
--  * Support requests with replies.
--  * Data export (everything a parent owns, as JSON) and account deletion support.
--  * Community professional badges can link to verified specialist listings.

-- ---------------------------------------------------------------------------
-- Founding Professional Program
-- ---------------------------------------------------------------------------
alter table public.specialists add column founding_professional boolean not null default false;
alter table public.specialists add column founding_since date;

create or replace function public.guard_specialist_founding()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or public.app_internal() then
    if new.founding_professional and new.founding_since is null then new.founding_since := current_date; end if;
    if not new.founding_professional then new.founding_since := null; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.founding_professional := false; new.founding_since := null;
  else
    new.founding_professional := old.founding_professional; new.founding_since := old.founding_since;
  end if;
  return new;
end $$;
create trigger guard_specialist_founding before insert or update on public.specialists
  for each row execute function public.guard_specialist_founding();
revoke execute on function public.guard_specialist_founding() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Recruitment CRM (admins only)
-- ---------------------------------------------------------------------------
create table public.recruitment_prospects (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  profession text check (char_length(profession) <= 80),
  clinic_name text check (char_length(clinic_name) <= 160),
  city text check (char_length(city) <= 80),
  email text check (char_length(email) <= 200),
  phone text check (char_length(phone) <= 40),
  source text check (char_length(source) <= 80),
  status text not null default 'prospect' check (status in (
    'prospect', 'contacted', 'interested', 'application_started', 'application_submitted', 'verified', 'not_interested')),
  founding_candidate boolean not null default false,
  next_follow_up date,
  notes text check (char_length(notes) <= 4000),
  specialist_id uuid references public.specialists(id) on delete set null,
  owner_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recruitment_prospects_status_idx on public.recruitment_prospects(status);
create trigger set_updated_at before update on public.recruitment_prospects for each row execute function public.set_updated_at();

create table public.recruitment_activity (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references public.recruitment_prospects(id) on delete cascade,
  actor_id uuid references public.users(id) on delete set null default auth.uid(),
  kind text not null check (kind in ('note', 'status', 'email', 'call', 'message', 'meeting')),
  body text check (char_length(body) <= 2000),
  from_status text,
  to_status text,
  created_at timestamptz not null default now()
);
create index recruitment_activity_prospect_idx on public.recruitment_activity(prospect_id, created_at desc);

create or replace function public.log_recruitment_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.recruitment_activity (prospect_id, actor_id, kind, from_status, to_status)
    values (new.id, auth.uid(), 'status', old.status, new.status);
  end if;
  return new;
end $$;
create trigger log_recruitment_status after update on public.recruitment_prospects for each row execute function public.log_recruitment_status();
revoke execute on function public.log_recruitment_status() from public, anon, authenticated;

alter table public.recruitment_prospects enable row level security;
alter table public.recruitment_activity enable row level security;
create policy recruitment_prospects_admin on public.recruitment_prospects for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy recruitment_activity_admin_read on public.recruitment_activity for select to authenticated using (public.is_admin());
create policy recruitment_activity_admin_insert on public.recruitment_activity for insert to authenticated
  with check (public.is_admin() and actor_id = auth.uid() and kind <> 'status');

-- ---------------------------------------------------------------------------
-- Support requests
-- ---------------------------------------------------------------------------
create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade default auth.uid(),
  category text not null check (category in ('account', 'billing', 'technical', 'privacy', 'data_export', 'account_deletion', 'safety', 'professional', 'other')),
  subject text not null check (char_length(subject) between 3 and 160),
  body text not null check (char_length(body) between 5 and 4000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  admin_reply text check (char_length(admin_reply) <= 4000),
  replied_by uuid references public.users(id) on delete set null,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_requests_user_idx on public.support_requests(user_id, created_at desc);
create trigger set_updated_at before update on public.support_requests for each row execute function public.set_updated_at();
alter table public.support_requests enable row level security;
create policy support_requests_select on public.support_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy support_requests_insert on public.support_requests for insert to authenticated with check (user_id = auth.uid() and status = 'open' and admin_reply is null);

create or replace function public.guard_support_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.support_requests where user_id = new.user_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'SUPPORT_RATE_LIMIT';
  end if;
  new.replied_by := null; new.replied_at := null;
  insert into public.notifications (user_id, kind, title, body, link)
  select u.id, 'system', 'New support request', left(new.subject, 140), '/admin?tab=support'
  from public.users u where u.app_role = 'admin' and not u.disabled;
  return new;
end $$;
create trigger guard_support_request before insert on public.support_requests for each row execute function public.guard_support_request();
revoke execute on function public.guard_support_request() from public, anon, authenticated;

create or replace function public.admin_reply_support(p_request uuid, p_status text, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.support_requests;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_status not in ('open', 'in_progress', 'resolved', 'closed') then raise exception 'INVALID_STATUS'; end if;
  update public.support_requests set status = p_status,
    admin_reply = coalesce(nullif(btrim(coalesce(p_reply, '')), ''), admin_reply),
    replied_by = case when nullif(btrim(coalesce(p_reply, '')), '') is not null then auth.uid() else replied_by end,
    replied_at = case when nullif(btrim(coalesce(p_reply, '')), '') is not null then now() else replied_at end
  where id = p_request returning * into r;
  if not found then raise exception 'Not found'; end if;
  if nullif(btrim(coalesce(p_reply, '')), '') is not null then
    insert into public.notifications (user_id, kind, title, body, link)
    values (r.user_id, 'system', 'LittleSteps support replied', left(r.subject, 140), '/support');
  end if;
end $$;
revoke execute on function public.admin_reply_support(uuid, text, text) from public, anon;
grant execute on function public.admin_reply_support(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin analytics (counts only)
-- ---------------------------------------------------------------------------
create or replace function public.admin_platform_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  return jsonb_build_object(
    'parents', (select count(*) from public.users where app_role = 'parent' and not disabled),
    'parents_30d', (select count(*) from public.users where app_role = 'parent' and created_at > now() - interval '30 days'),
    'children', (select count(*) from public.child_profiles where not is_demo and not archived),
    'plus_users', (select count(*) from public.users where subscription_tier = 'plus'),
    'active_subscriptions', (select count(*) from public.subscriptions where status = 'active' and current_period_end > now()),
    'mrr_centavos', (select coalesce(sum(case s.billing_cycle when 'monthly' then p.amount_centavos else round(p.amount_centavos / 12.0) end), 0)
       from public.subscriptions s join public.plan_prices p on p.plan = s.plan and p.billing_cycle = s.billing_cycle
       where s.status = 'active' and s.current_period_end > now() and not s.cancel_at_period_end),
    'revenue_30d_centavos', (select coalesce(sum(amount_centavos), 0) from public.payment_records where status = 'paid' and paid_at > now() - interval '30 days'),
    'professionals_listed', (select count(*) from public.specialists where status = 'verified' and not is_seed),
    'founding_professionals', (select count(*) from public.specialists where founding_professional),
    'pending_verifications', (select count(*) from public.specialists where status in ('pending', 'under_review'))
       + (select count(*) from public.professional_verifications where status = 'pending'),
    'bookings_30d', (select count(*) from public.appointment_bookings where created_at > now() - interval '30 days'),
    'bookings_upcoming', (select count(*) from public.appointment_bookings where status = 'confirmed' and starts_at > now()),
    'bookings_pending', (select count(*) from public.appointment_bookings where status = 'pending' and starts_at > now()),
    'messages_7d', (select count(*) from public.messages where created_at > now() - interval '7 days'),
    'community_members', (select count(*) from public.community_members),
    'posts_7d', (select count(*) from public.community_posts where created_at > now() - interval '7 days' and not is_seed),
    'comments_7d', (select count(*) from public.community_comments where created_at > now() - interval '7 days'),
    'open_reports', (select count(*) from public.community_reports where status = 'open') + (select count(*) from public.message_reports where status = 'open'),
    'open_support', (select count(*) from public.support_requests where status in ('open', 'in_progress')),
    'recruitment', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.recruitment_prospects group by 1) t)
  );
end $$;
revoke execute on function public.admin_platform_stats() from public, anon;
grant execute on function public.admin_platform_stats() to authenticated;

create or replace function public.admin_set_founding(p_specialist uuid, p_founding boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  update public.specialists set founding_professional = p_founding where id = p_specialist;
  if not found then raise exception 'Not found'; end if;
end $$;
revoke execute on function public.admin_set_founding(uuid, boolean) from public, anon;
grant execute on function public.admin_set_founding(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Community badge -> verified specialist listing
-- ---------------------------------------------------------------------------
create or replace function public.community_specialist_links(p_users uuid[])
returns table (user_id uuid, specialist_id uuid, founding boolean) language sql stable security definer set search_path = public as $$
  select s.user_id, s.id, s.founding_professional from public.specialists s
  where s.user_id = any(p_users[1:200]) and public.specialist_listed(s.id);
$$;
revoke execute on function public.community_specialist_links(uuid[]) from public, anon;
grant execute on function public.community_specialist_links(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Account deletion: the note-deleted access log must not point at a share or
-- child that is being removed in the same cascade.
-- ---------------------------------------------------------------------------
create or replace function public.log_professional_note()
returns trigger language plpgsql security definer set search_path = public as $$
declare r public.professional_notes := coalesce(new, old);
begin
  if tg_op = 'DELETE' and (
    not exists (select 1 from public.child_record_shares where id = r.share_id)
    or not exists (select 1 from public.child_profiles where id = r.child_id)) then
    return r;
  end if;
  begin
    insert into public.professional_access_logs (share_id, specialist_id, actor_id, child_id, record_type, action)
    values (r.share_id, r.specialist_id, auth.uid(), r.child_id, 'professional_notes',
            case tg_op when 'INSERT' then 'note_created' when 'UPDATE' then 'note_updated' else 'note_deleted' end);
  exception when foreign_key_violation then
    if tg_op <> 'DELETE' then raise; end if;
  end;
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- Data export: everything the signed-in user owns, as JSON (DPA right of access).
-- Rows are selected by ownership columns and by children the user owns.
-- Other people's private data (e.g. the other side of a conversation) is excluded.
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_children uuid[];
  v_out jsonb := '{}'::jsonb;
  v_rows jsonb;
  t record;
  v_col text;
begin
  if v_uid is null then raise exception 'Forbidden'; end if;
  if (select count(*) from public.audit_logs where actor_id = v_uid and action = 'data_export' and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'EXPORT_RATE_LIMIT';
  end if;
  select coalesce(array_agg(id), '{}') into v_children from public.child_profiles where owner_id = v_uid;

  for t in
    select c.table_name,
      (select string_agg(col.column_name, ',') from information_schema.columns col
        where col.table_schema = 'public' and col.table_name = c.table_name
          and col.column_name in ('user_id', 'owner_id', 'parent_id', 'author_id', 'sender_id', 'reporter_id', 'blocker_id', 'created_by', 'child_id')) as cols
    from information_schema.tables c
    where c.table_schema = 'public' and c.table_type = 'BASE TABLE'
      and c.table_name not in ('audit_logs', 'app_errors', 'payment_events', 'message_reports', 'community_reports', 'community_moderation_actions',
        'recruitment_prospects', 'recruitment_activity', 'plan_prices', 'conversation_participants')
  loop
    continue when t.cols is null;
    v_rows := null;
    foreach v_col in array string_to_array(t.cols, ',') loop
      execute format(
        'select jsonb_agg(to_jsonb(x)) from (select * from public.%I where %I = any($1) limit 5000) x',
        t.table_name, v_col)
      using case when v_col = 'child_id' then v_children else array[v_uid] end
      into v_rows;
      exit when v_rows is not null;
    end loop;
    if v_rows is not null then v_out := v_out || jsonb_build_object(t.table_name, v_rows); end if;
  end loop;

  -- Child profiles themselves (owner) and the account row.
  v_out := v_out || jsonb_build_object(
    'users', (select jsonb_agg(jsonb_build_object('id', id, 'email', email, 'subscription_tier', subscription_tier, 'created_at', created_at)) from public.users where id = v_uid),
    'exported_at', now());
  insert into public.audit_logs (actor_id, action, table_name, details) values (v_uid, 'data_export', 'users', jsonb_build_object('tables', (select count(*) from jsonb_object_keys(v_out))));
  return v_out;
end $$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
