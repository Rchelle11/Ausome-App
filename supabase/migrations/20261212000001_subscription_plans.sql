-- LittleSteps subscription plans.
--  * Free: 1 child profile, core trackers, basic reports, 20 AI Support Credits a month.
--  * Plus (monthly or yearly): more children, Find a Specialist, booking, professional
--    messaging, Parent Circle, premium activities, advanced reports, 300 credits a month.
--  * Plus access ends exactly when the paid period ends, even before the daily job runs.
--  * Nothing is ever deleted when Plus ends: children, records, bookings and messages stay.

-- ---------------------------------------------------------------------------
-- Effective plan
-- ---------------------------------------------------------------------------
create or replace function public.user_has_plus(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = p_user and u.subscription_tier = 'plus')
    and not exists (select 1 from public.subscriptions s
                    where s.user_id = p_user and s.status = 'active' and s.current_period_end <= now());
$$;
revoke execute on function public.user_has_plus(uuid) from public, anon, authenticated;

-- The signed-in user may use Plus features (staff can always review them).
create or replace function public.plus_access()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.user_has_plus(auth.uid()) or public.is_staff());
$$;
revoke execute on function public.plus_access() from public, anon;
grant execute on function public.plus_access() to authenticated;

-- Verified professionals take part in Parent Circle for free; they are never charged.
create or replace function public.community_has_plus()
returns boolean language sql stable security definer set search_path = public as $$
  select public.plus_access()
    or exists (select 1 from public.professional_profiles p where p.user_id = auth.uid() and p.status = 'verified')
    or exists (select 1 from public.specialists sp where sp.user_id = auth.uid() and sp.status = 'verified');
$$;

-- ---------------------------------------------------------------------------
-- Child profiles: Free 1, Plus 10. Existing children are never removed or locked.
-- ---------------------------------------------------------------------------
create or replace function public.child_limit_for(p_tier text)
returns int language sql immutable set search_path = public as $$
  select case p_tier when 'plus' then 10 else 1 end;
$$;

create or replace function public.enforce_child_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_tier text; v_count int;
begin
  v_tier := case when public.user_has_plus(new.owner_id) then 'plus' else 'free' end;
  select count(*) into v_count from public.child_profiles
    where owner_id = new.owner_id and not archived and not is_demo;
  if not new.is_demo and v_count >= public.child_limit_for(v_tier) then
    raise exception 'CHILD_LIMIT_REACHED: your % plan allows % child profile(s)', v_tier, public.child_limit_for(v_tier);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Find a Specialist: Plus only. A parent keeps seeing professionals they already
-- booked, messaged or shared records with, so history stays readable after Plus ends.
-- ---------------------------------------------------------------------------
create or replace function public.specialist_related(p_specialist uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.appointment_bookings b where b.specialist_id = p_specialist and b.parent_id = auth.uid())
    or exists (select 1 from public.appointment_requests r where r.specialist_id = p_specialist and r.parent_id = auth.uid())
    or exists (select 1 from public.conversations c where c.specialist_id = p_specialist and c.parent_id = auth.uid())
    or exists (select 1 from public.child_record_shares s where s.specialist_id = p_specialist and s.owner_id = auth.uid()));
$$;
revoke execute on function public.specialist_related(uuid) from public, anon;
grant execute on function public.specialist_related(uuid) to authenticated;

create or replace function public.specialist_can_view(p_specialist uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.specialist_owner(p_specialist)
    or (public.specialist_listed(p_specialist) and (public.plus_access() or public.specialist_related(p_specialist)));
$$;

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
    where public.specialist_listed(s.id) and public.plus_access()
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

-- New bookings, requests, record shares and conversations need Plus (for the parent).
-- Named aa_* so they run before the other insert triggers (Postgres fires them alphabetically).
create or replace function public.require_plus_for_parent()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_parent uuid;
begin
  if tg_table_name = 'child_record_shares' then v_parent := new.owner_id; else v_parent := new.parent_id; end if;
  if auth.uid() is not null and v_parent = auth.uid() and not public.plus_access() then
    raise exception 'PLUS_REQUIRED';
  end if;
  return new;
end $$;
revoke execute on function public.require_plus_for_parent() from public, anon, authenticated;
create trigger aa_require_plus before insert on public.appointment_bookings for each row execute function public.require_plus_for_parent();
create trigger aa_require_plus before insert on public.appointment_requests for each row execute function public.require_plus_for_parent();
create trigger aa_require_plus before insert on public.child_record_shares for each row execute function public.require_plus_for_parent();
create trigger aa_require_plus before insert on public.conversations for each row execute function public.require_plus_for_parent();

-- Parents need Plus to send; professionals can always reply (they are never charged).
create or replace function public.require_plus_to_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from public.conversations c where c.id = new.conversation_id and c.parent_id = auth.uid())
     and not public.plus_access() then
    raise exception 'PLUS_REQUIRED';
  end if;
  return new;
end $$;
revoke execute on function public.require_plus_to_message() from public, anon, authenticated;
create trigger aa_require_plus before insert on public.messages for each row execute function public.require_plus_to_message();

-- ---------------------------------------------------------------------------
-- Parent Circle: Plus (and verified professionals) only. Your own posts stay yours.
-- ---------------------------------------------------------------------------
drop policy cp_select on public.community_posts;
create policy cp_select on public.community_posts for select using (
  author_id = auth.uid()
  or public.is_staff()
  or (status = 'published'
      and public.community_is_member()
      and public.community_has_plus()
      and (group_id is null or public.community_is_group_member(group_id))
      and not public.community_blocked_between(author_id)));
-- Joining stays open (professionals join to apply for verification); joining alone
-- shows nothing: reading and taking part need Plus or a verified professional badge.

-- ---------------------------------------------------------------------------
-- Premium activities: Plus only.
-- ---------------------------------------------------------------------------
drop policy activity_select on public.activity_library;
create policy activity_select on public.activity_library for select using (
  (owner_id is null and published and (not is_premium or public.plus_access())) or owner_id = auth.uid() or public.is_staff());

-- ---------------------------------------------------------------------------
-- AI Support Credits: monthly allowance (Manila calendar month), no rollover.
-- A request reserves a credit first; it is charged only if the answer is produced,
-- and refunded if the system fails. One request id can never be charged twice.
-- ---------------------------------------------------------------------------
create table public.ai_credit_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  request_id uuid not null,
  period_start date not null,
  credits int not null default 1 check (credits between 1 and 10),
  feature text not null default 'assistant' check (feature in ('assistant')),
  status text not null default 'reserved' check (status in ('reserved', 'charged', 'refunded')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (user_id, request_id)
);
create index ai_credit_events_user_idx on public.ai_credit_events(user_id, period_start, created_at desc);
alter table public.ai_credit_events enable row level security;
create policy ai_credit_events_select on public.ai_credit_events for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.ai_credit_period()
returns date language sql stable set search_path = public as $$
  select (date_trunc('month', now() at time zone 'Asia/Manila'))::date;
$$;

create or replace function public.ai_credit_allowance(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when public.user_has_plus(p_user) then 300 else 20 end;
$$;
revoke execute on function public.ai_credit_allowance(uuid) from public, anon, authenticated;

-- Charged credits plus in-flight reservations (a stuck reservation stops counting after 15 minutes).
create or replace function public.ai_credits_used(p_user uuid, p_period date)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(credits), 0)::int from public.ai_credit_events
  where user_id = p_user and period_start = p_period
    and (status = 'charged' or (status = 'reserved' and created_at > now() - interval '15 minutes'));
$$;
revoke execute on function public.ai_credits_used(uuid, date) from public, anon, authenticated;

create or replace function public.my_ai_credits()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_period date := public.ai_credit_period(); v_allow int; v_used int;
begin
  if auth.uid() is null then raise exception 'Forbidden'; end if;
  v_allow := public.ai_credit_allowance(auth.uid());
  v_used := public.ai_credits_used(auth.uid(), v_period);
  return jsonb_build_object('allowance', v_allow, 'used', least(v_used, v_allow), 'remaining', greatest(v_allow - v_used, 0),
    'period_start', v_period, 'resets_on', (v_period + interval '1 month')::date, 'plus', public.user_has_plus(auth.uid()));
end $$;
revoke execute on function public.my_ai_credits() from public, anon;
grant execute on function public.my_ai_credits() to authenticated;

create or replace function public.reserve_ai_credit(p_request uuid, p_credits int default 1)
returns int language plpgsql security definer set search_path = public as $$
declare v_period date := public.ai_credit_period(); v_allow int; v_used int;
begin
  if auth.uid() is null then raise exception 'Forbidden'; end if;
  if p_request is null or p_credits not between 1 and 10 then raise exception 'INVALID_REQUEST'; end if;
  perform 1 from public.users where id = auth.uid() for update;  -- one reservation at a time per user
  if exists (select 1 from public.ai_credit_events where user_id = auth.uid() and request_id = p_request) then
    raise exception 'DUPLICATE_REQUEST';
  end if;
  v_allow := public.ai_credit_allowance(auth.uid());
  v_used := public.ai_credits_used(auth.uid(), v_period);
  if v_used + p_credits > v_allow then raise exception 'AI_LIMIT_REACHED'; end if;
  insert into public.ai_credit_events (user_id, request_id, period_start, credits) values (auth.uid(), p_request, v_period, p_credits);
  return v_allow - v_used - p_credits;
end $$;
revoke execute on function public.reserve_ai_credit(uuid, int) from public, anon;
grant execute on function public.reserve_ai_credit(uuid, int) to authenticated;

create or replace function public.settle_ai_credit(p_request uuid, p_success boolean)
returns int language plpgsql security definer set search_path = public as $$
declare r public.ai_credit_events;
begin
  if auth.uid() is null then raise exception 'Forbidden'; end if;
  update public.ai_credit_events set status = case when p_success then 'charged' else 'refunded' end, settled_at = now()
    where user_id = auth.uid() and request_id = p_request and status = 'reserved' returning * into r;
  if not found then raise exception 'NOT_RESERVED'; end if;
  if p_success then
    perform set_config('littlesteps.internal', 'on', true);
    update public.users set ai_messages_used = case when ai_usage_period = r.period_start then ai_messages_used + r.credits else r.credits end,
      ai_usage_period = r.period_start where id = auth.uid();
    perform set_config('littlesteps.internal', '', true);
  end if;
  return greatest(public.ai_credit_allowance(auth.uid()) - public.ai_credits_used(auth.uid(), r.period_start), 0);
end $$;
revoke execute on function public.settle_ai_credit(uuid, boolean) from public, anon;
grant execute on function public.settle_ai_credit(uuid, boolean) to authenticated;

-- The old one-step counter is replaced by reserve/settle.
drop function if exists public.consume_ai_message();
