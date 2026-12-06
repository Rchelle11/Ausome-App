-- Platform expansion, phase 2: appointment booking with real time slots.
--  * Professionals publish booking settings, weekly hours (specialist_availability),
--    breaks and blocked dates.
--  * Parents pick a free slot; the booking stays "pending" until the professional confirms.
--  * Every change goes through checked functions and is kept in a status history.
--  * An exclusion constraint makes double-booking impossible, even under concurrent requests.

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Professional schedule
-- ---------------------------------------------------------------------------
create table public.specialist_booking_settings (
  specialist_id uuid primary key references public.specialists(id) on delete cascade,
  enabled boolean not null default false,
  slot_minutes int not null default 60 check (slot_minutes between 15 and 240),
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 120),
  min_notice_hours int not null default 24 check (min_notice_hours between 0 and 336),
  max_days_ahead int not null default 60 check (max_days_ahead between 1 and 180),
  timezone text not null default 'Asia/Manila' check (timezone in ('Asia/Manila')),
  fee_in_person numeric(10,2) check (fee_in_person >= 0),
  fee_online numeric(10,2) check (fee_online >= 0),
  online_instructions text check (char_length(online_instructions) <= 500),
  cancellation_policy text check (char_length(cancellation_policy) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.specialist_breaks (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  weekday int check (weekday between 0 and 6), -- null = every day
  start_time time not null,
  end_time time not null,
  label text check (char_length(label) <= 60),
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index specialist_breaks_idx on public.specialist_breaks(specialist_id);

create table public.specialist_blocked_dates (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  blocked_on date not null,
  reason text check (char_length(reason) <= 120),
  created_at timestamptz not null default now(),
  unique (specialist_id, blocked_on)
);

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
create table public.appointment_bookings (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.users(id) on delete cascade,
  child_id uuid not null references public.child_profiles(id) on delete cascade,
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  clinic_id uuid references public.specialist_clinics(id) on delete set null,
  service text check (char_length(service) <= 40),
  mode text not null check (mode in ('in_person', 'online')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  slot tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  status text not null default 'pending' check (status in (
    'pending', 'confirmed', 'alternative_proposed', 'reschedule_requested',
    'cancelled_parent', 'cancelled_professional', 'completed', 'no_show')),
  child_label text not null check (char_length(child_label) between 1 and 40),
  child_age_months int,
  concerns text[] not null default '{}'
    check (concerns <@ array['autism_assessment', 'autism_support', 'speech_delay', 'developmental_delay', 'behavior', 'sensory', 'feeding', 'other']),
  reason text not null check (char_length(reason) between 3 and 1500),
  referral_document_id uuid references public.uploaded_documents(id) on delete set null,
  proposed_starts_at timestamptz,
  proposed_ends_at timestamptz,
  professional_message text check (char_length(professional_message) <= 1000),
  parent_message text check (char_length(parent_message) <= 1000),
  fee_quoted numeric(10,2),
  appointment_id uuid references public.appointments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((proposed_starts_at is null) = (proposed_ends_at is null)),
  -- A professional can never hold two active bookings at the same time.
  constraint appointment_bookings_no_overlap exclude using gist (specialist_id with =, slot with &&)
    where (status in ('pending', 'confirmed', 'reschedule_requested'))
);
create index appointment_bookings_parent_idx on public.appointment_bookings(parent_id, starts_at desc);
create index appointment_bookings_specialist_idx on public.appointment_bookings(specialist_id, starts_at);
create index appointment_bookings_child_idx on public.appointment_bookings(child_id);

create table public.appointment_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.appointment_bookings(id) on delete cascade,
  from_status text,
  to_status text not null,
  actor_id uuid references public.users(id) on delete set null,
  actor_role text not null check (actor_role in ('parent', 'professional', 'system')),
  note text check (char_length(note) <= 1000),
  starts_at timestamptz,
  created_at timestamptz not null default now()
);
create index appointment_status_history_idx on public.appointment_status_history(booking_id, created_at);

create trigger set_updated_at before update on public.specialist_booking_settings for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.appointment_bookings for each row execute function public.set_updated_at();
create trigger audit_appointment_bookings after insert or update or delete on public.appointment_bookings for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- RLS: schedules are managed by their professional; bookings are read-only to
-- the people involved and change only through the functions below.
-- ---------------------------------------------------------------------------
alter table public.specialist_booking_settings enable row level security;
alter table public.specialist_breaks enable row level security;
alter table public.specialist_blocked_dates enable row level security;
alter table public.appointment_bookings enable row level security;
alter table public.appointment_status_history enable row level security;

create policy booking_settings_select on public.specialist_booking_settings for select to authenticated
  using (public.specialist_owner(specialist_id) or public.specialist_listed(specialist_id) or public.is_admin());
create policy booking_settings_write on public.specialist_booking_settings for all to authenticated
  using (public.specialist_owner(specialist_id)) with check (public.specialist_owner(specialist_id));

create policy specialist_breaks_select on public.specialist_breaks for select to authenticated
  using (public.specialist_owner(specialist_id) or public.is_admin());
create policy specialist_breaks_write on public.specialist_breaks for all to authenticated
  using (public.specialist_owner(specialist_id)) with check (public.specialist_owner(specialist_id));

create policy specialist_blocked_select on public.specialist_blocked_dates for select to authenticated
  using (public.specialist_owner(specialist_id) or public.is_admin());
create policy specialist_blocked_write on public.specialist_blocked_dates for all to authenticated
  using (public.specialist_owner(specialist_id)) with check (public.specialist_owner(specialist_id));

create policy appointment_bookings_select on public.appointment_bookings for select to authenticated
  using (parent_id = auth.uid() or public.has_child_access(child_id, 'therapy', false) or public.specialist_owner(specialist_id));

create policy appointment_history_select on public.appointment_status_history for select to authenticated
  using (exists (select 1 from public.appointment_bookings b where b.id = booking_id
    and (b.parent_id = auth.uid() or public.has_child_access(b.child_id, 'therapy', false) or public.specialist_owner(b.specialist_id))));

-- ---------------------------------------------------------------------------
-- Free slots
-- ---------------------------------------------------------------------------
create or replace function public.booking_open(p_specialist uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.specialist_listed(p_specialist)
    and exists (select 1 from public.specialists s where s.id = p_specialist and s.user_id is not null)
    and coalesce((select enabled from public.specialist_booking_settings where specialist_id = p_specialist), false);
$$;

-- Returns free start times. Only times are exposed, never who booked what.
create or replace function public.specialist_open_slots(p_specialist uuid, p_from date, p_to date, p_mode text default null)
returns table (starts_at timestamptz, ends_at timestamptz, mode text, clinic_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  st public.specialist_booking_settings;
  v_today date;
begin
  if not public.booking_open(p_specialist) and not public.specialist_owner(p_specialist) then return; end if;
  select * into st from public.specialist_booking_settings where specialist_id = p_specialist;
  if not found then return; end if;
  v_today := (now() at time zone st.timezone)::date;
  p_from := greatest(p_from, v_today);
  p_to := least(p_to, v_today + st.max_days_ahead, p_from + 62);
  return query
  with days as (
    select d::date as day from generate_series(p_from, p_to, interval '1 day') d
    where not exists (select 1 from public.specialist_blocked_dates b where b.specialist_id = p_specialist and b.blocked_on = d::date)
  ),
  windows as (
    select dy.day, a.mode, a.clinic_id,
      ((dy.day + a.start_time) at time zone st.timezone) as w_start,
      ((dy.day + a.end_time) at time zone st.timezone) as w_end
    from days dy join public.specialist_availability a
      on a.specialist_id = p_specialist and a.weekday = extract(dow from dy.day)::int
    where p_mode is null or a.mode = p_mode
  ),
  candidates as (
    select w.day, w.mode, w.clinic_id, g as s, g + make_interval(mins => st.slot_minutes) as e
    from windows w,
      generate_series(w.w_start, w.w_end - make_interval(mins => st.slot_minutes), make_interval(mins => st.slot_minutes + st.buffer_minutes)) g
  )
  select distinct on (c.s, c.mode) c.s, c.e, c.mode, c.clinic_id
  from candidates c
  where c.s >= now() + make_interval(hours => st.min_notice_hours)
    and not exists (
      select 1 from public.specialist_breaks br
      where br.specialist_id = p_specialist and (br.weekday is null or br.weekday = extract(dow from c.day)::int)
        and tstzrange(((c.day + br.start_time) at time zone st.timezone), ((c.day + br.end_time) at time zone st.timezone)) && tstzrange(c.s, c.e))
    and not exists (
      select 1 from public.appointment_bookings b
      where b.specialist_id = p_specialist and b.status in ('pending', 'confirmed', 'reschedule_requested')
        and b.slot && tstzrange(c.s - make_interval(mins => st.buffer_minutes), c.e + make_interval(mins => st.buffer_minutes)))
  order by c.s, c.mode, c.clinic_id nulls last;
end $$;

-- ---------------------------------------------------------------------------
-- Booking and status changes
-- ---------------------------------------------------------------------------
create or replace function public.booking_log(p_booking uuid, p_from text, p_to text, p_role text, p_note text, p_starts timestamptz)
returns void language sql security definer set search_path = public as $$
  insert into public.appointment_status_history (booking_id, from_status, to_status, actor_id, actor_role, note, starts_at)
  values (p_booking, p_from, p_to, auth.uid(), p_role, p_note, p_starts);
$$;
revoke execute on function public.booking_log(uuid, text, text, text, text, timestamptz) from public, anon, authenticated;

create or replace function public.book_slot(
  p_specialist uuid, p_child uuid, p_starts_at timestamptz, p_mode text, p_service text,
  p_child_label text, p_concerns text[], p_reason text, p_document uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  st public.specialist_booking_settings;
  v_slot record;
  v_id uuid;
  v_birthday date;
  v_sp public.specialists;
begin
  if auth.uid() is null then raise exception 'Forbidden'; end if;
  if not public.has_child_access(p_child, 'therapy', true) then raise exception 'Forbidden'; end if;
  if not public.booking_open(p_specialist) then raise exception 'BOOKING_NOT_AVAILABLE'; end if;
  if public.specialist_owner(p_specialist) then raise exception 'CANNOT_BOOK_SELF'; end if;
  -- Serialise bookings for this professional so the slot check and insert are atomic.
  select * into st from public.specialist_booking_settings where specialist_id = p_specialist for update;
  if (select count(*) from public.appointment_bookings b where b.parent_id = auth.uid() and b.status = 'pending') >= 5 then
    raise exception 'TOO_MANY_PENDING';
  end if;
  select * into v_slot from public.specialist_open_slots(p_specialist, (p_starts_at at time zone st.timezone)::date, (p_starts_at at time zone st.timezone)::date, p_mode) s
  where s.starts_at = p_starts_at limit 1;
  if not found then raise exception 'SLOT_UNAVAILABLE'; end if;
  if p_document is not null and not exists (select 1 from public.uploaded_documents d where d.id = p_document and d.child_id = p_child) then
    raise exception 'INVALID_DOCUMENT';
  end if;
  select birthday into v_birthday from public.child_profiles where id = p_child;
  select * into v_sp from public.specialists where id = p_specialist;
  insert into public.appointment_bookings (parent_id, child_id, specialist_id, clinic_id, service, mode, starts_at, ends_at, status,
    child_label, child_age_months, concerns, reason, referral_document_id, fee_quoted)
  values (auth.uid(), p_child, p_specialist, case when p_mode = 'in_person' then v_slot.clinic_id end, nullif(btrim(p_service), ''), p_mode,
    v_slot.starts_at, v_slot.ends_at, 'pending', btrim(p_child_label),
    (extract(year from age(current_date, v_birthday)) * 12 + extract(month from age(current_date, v_birthday)))::int,
    coalesce(p_concerns, '{}'), btrim(p_reason), p_document,
    case when p_mode = 'online' then st.fee_online else st.fee_in_person end)
  returning id into v_id;
  perform public.booking_log(v_id, null, 'pending', 'parent', null, v_slot.starts_at);
  insert into public.notifications (user_id, kind, title, body)
  values (v_sp.user_id, 'appointment', 'New booking request',
    'A parent asked for ' || to_char(v_slot.starts_at at time zone st.timezone, 'Dy DD Mon, HH12:MI AM') || '. Please confirm, decline or suggest another time.');
  return v_id;
exception when exclusion_violation then
  raise exception 'SLOT_UNAVAILABLE';
end $$;

create or replace function public.booking_update(p_booking uuid, p_action text, p_message text default null, p_starts_at timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  b public.appointment_bookings;
  st public.specialist_booking_settings;
  v_sp public.specialists;
  v_role text;
  v_to text;
  v_len interval;
  v_msg text := nullif(btrim(coalesce(p_message, '')), '');
  v_notify uuid;
  v_title text;
  v_appt uuid;
  v_from text;
begin
  select * into b from public.appointment_bookings where id = p_booking for update;
  if not found then raise exception 'Not found'; end if;
  v_from := b.status;
  select * into v_sp from public.specialists where id = b.specialist_id;
  select * into st from public.specialist_booking_settings where specialist_id = b.specialist_id;
  if v_sp.user_id = auth.uid() then v_role := 'professional';
  elsif b.parent_id = auth.uid() then v_role := 'parent';
  else raise exception 'Forbidden'; end if;
  v_len := b.ends_at - b.starts_at;

  if v_role = 'professional' then
    case p_action
      when 'confirm' then
        if b.status <> 'pending' then raise exception 'INVALID_STATUS'; end if;
        v_to := 'confirmed'; v_title := 'Appointment confirmed';
      when 'decline' then
        if b.status not in ('pending', 'alternative_proposed') then raise exception 'INVALID_STATUS'; end if;
        v_to := 'cancelled_professional'; v_title := 'Booking request declined';
      when 'propose' then
        if b.status <> 'pending' then raise exception 'INVALID_STATUS'; end if;
        if p_starts_at is null or p_starts_at < now() then raise exception 'TIME_REQUIRED'; end if;
        v_to := 'alternative_proposed'; v_title := 'A different time was suggested';
      when 'accept_reschedule' then
        if b.status <> 'reschedule_requested' then raise exception 'INVALID_STATUS'; end if;
        v_to := 'confirmed'; v_title := 'New time confirmed';
      when 'decline_reschedule' then
        if b.status <> 'reschedule_requested' then raise exception 'INVALID_STATUS'; end if;
        v_to := 'confirmed'; v_title := 'Reschedule not possible — original time stays';
      when 'cancel' then
        if b.status not in ('confirmed', 'reschedule_requested') then raise exception 'INVALID_STATUS'; end if;
        if v_msg is null then raise exception 'MESSAGE_REQUIRED'; end if;
        v_to := 'cancelled_professional'; v_title := 'Appointment cancelled by the professional';
      when 'complete' then
        if b.status <> 'confirmed' or b.starts_at > now() then raise exception 'INVALID_STATUS'; end if;
        v_to := 'completed';
      when 'no_show' then
        if b.status <> 'confirmed' or b.starts_at > now() then raise exception 'INVALID_STATUS'; end if;
        v_to := 'no_show';
      else raise exception 'INVALID_ACTION';
    end case;
    v_notify := b.parent_id;
  else
    case p_action
      when 'cancel' then
        if b.status not in ('pending', 'confirmed', 'alternative_proposed', 'reschedule_requested') then raise exception 'INVALID_STATUS'; end if;
        v_to := 'cancelled_parent'; v_title := 'Booking cancelled by the parent';
      when 'accept_alternative' then
        if b.status <> 'alternative_proposed' then raise exception 'INVALID_STATUS'; end if;
        if b.proposed_starts_at < now() then raise exception 'TIME_PASSED'; end if;
        v_to := 'confirmed'; v_title := 'Parent accepted your suggested time';
      when 'request_reschedule' then
        if b.status <> 'confirmed' then raise exception 'INVALID_STATUS'; end if;
        if p_starts_at is null then raise exception 'TIME_REQUIRED'; end if;
        -- the new time must be a free slot right now
        if not exists (select 1 from public.specialist_open_slots(b.specialist_id, (p_starts_at at time zone st.timezone)::date,
            (p_starts_at at time zone st.timezone)::date, b.mode) s where s.starts_at = p_starts_at) then
          raise exception 'SLOT_UNAVAILABLE';
        end if;
        v_to := 'reschedule_requested'; v_title := 'Reschedule requested';
      else raise exception 'INVALID_ACTION';
    end case;
    v_notify := v_sp.user_id;
  end if;

  perform set_config('littlesteps.internal', 'on', true);
  if p_action = 'propose' then
    update public.appointment_bookings set status = v_to, proposed_starts_at = p_starts_at, proposed_ends_at = p_starts_at + v_len,
      professional_message = coalesce(v_msg, professional_message) where id = b.id;
  elsif p_action = 'request_reschedule' then
    update public.appointment_bookings set status = v_to, proposed_starts_at = p_starts_at, proposed_ends_at = p_starts_at + v_len,
      parent_message = coalesce(v_msg, parent_message) where id = b.id;
  elsif p_action in ('accept_alternative', 'accept_reschedule') then
    update public.appointment_bookings set status = v_to, starts_at = b.proposed_starts_at, ends_at = b.proposed_ends_at,
      proposed_starts_at = null, proposed_ends_at = null,
      professional_message = case when v_role = 'professional' then coalesce(v_msg, professional_message) else professional_message end,
      parent_message = case when v_role = 'parent' then coalesce(v_msg, parent_message) else parent_message end
    where id = b.id;
  elsif p_action = 'decline_reschedule' then
    update public.appointment_bookings set status = v_to, proposed_starts_at = null, proposed_ends_at = null,
      professional_message = coalesce(v_msg, professional_message) where id = b.id;
  else
    update public.appointment_bookings set status = v_to,
      professional_message = case when v_role = 'professional' then coalesce(v_msg, professional_message) else professional_message end,
      parent_message = case when v_role = 'parent' then coalesce(v_msg, parent_message) else parent_message end
    where id = b.id;
  end if;
  select * into b from public.appointment_bookings where id = p_booking;

  -- Keep the child's calendar in step.
  if b.status = 'confirmed' then
    if b.appointment_id is null then
      insert into public.appointments (child_id, title, appointment_type, starts_at, provider, location, specialist_id, status, mode, created_by)
      values (b.child_id, 'Appointment with ' || v_sp.full_name, 'specialist', b.starts_at, v_sp.full_name,
        case when b.mode = 'online' then 'Online' else (select name from public.specialist_clinics where id = b.clinic_id) end,
        b.specialist_id, 'scheduled', b.mode, b.parent_id)
      returning id into v_appt;
      update public.appointment_bookings set appointment_id = v_appt where id = b.id;
    else
      update public.appointments set starts_at = b.starts_at, status = 'scheduled' where id = b.appointment_id;
    end if;
  elsif b.appointment_id is not null then
    update public.appointments set status = case b.status when 'completed' then 'completed' when 'no_show' then 'missed' else 'cancelled' end
    where id = b.appointment_id;
  end if;
  perform set_config('littlesteps.internal', '', true);

  perform public.booking_log(b.id, v_from, v_to, v_role, v_msg, coalesce(b.proposed_starts_at, b.starts_at));
  if v_title is not null and v_notify is not null then
    insert into public.notifications (user_id, child_id, kind, title, body)
    values (v_notify, case when v_role = 'professional' then b.child_id end, 'appointment', v_title,
      v_sp.full_name || ' · ' || to_char(coalesce(b.proposed_starts_at, b.starts_at) at time zone coalesce(st.timezone, 'Asia/Manila'), 'Dy DD Mon, HH12:MI AM')
        || coalesce(' — ' || v_msg, ''));
  end if;
exception when exclusion_violation then
  raise exception 'SLOT_UNAVAILABLE';
end $$;

revoke execute on function public.specialist_open_slots(uuid, date, date, text), public.book_slot(uuid, uuid, timestamptz, text, text, text, text[], text, uuid),
  public.booking_update(uuid, text, text, timestamptz), public.booking_open(uuid) from public, anon;
grant execute on function public.specialist_open_slots(uuid, date, date, text), public.book_slot(uuid, uuid, timestamptz, text, text, text, text[], text, uuid),
  public.booking_update(uuid, text, text, timestamptz), public.booking_open(uuid) to authenticated;
