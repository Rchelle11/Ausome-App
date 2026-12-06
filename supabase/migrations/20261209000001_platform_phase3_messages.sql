-- Platform expansion, phase 3: LittleSteps Messages and notifications.
--  * One conversation per parent and professional, opened only when they already
--    have a booking, an in-app request or a record share between them.
--  * Only participants can read messages (RLS; Realtime follows RLS).
--  * Sending, reading, reporting and blocking go through checked functions.
--  * Admins never browse conversations; they see a reported message only through
--    a function that requires a reason and writes an audit entry.
--  * Notifications gain categories, links and per-user preferences.

-- ---------------------------------------------------------------------------
-- Notifications: categories, links, preferences
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'reminder', 'appointment', 'invite', 'system', 'message', 'community', 'subscription', 'verification'));
alter table public.notifications add column link text check (link is null or (link ~ '^/[A-Za-z0-9/_?=&%.-]*$' and char_length(link) <= 300));

create table public.notification_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  messages boolean not null default true,
  appointments boolean not null default true,
  community boolean not null default true,
  subscription boolean not null default true,
  verification boolean not null default true,
  reminders boolean not null default true,
  email_enabled boolean not null default false,
  email_messages boolean not null default false,
  email_appointments boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.notification_preferences for each row execute function public.set_updated_at();
alter table public.notification_preferences enable row level security;
create policy notification_prefs_own on public.notification_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Drops in-app notifications for categories the user switched off.
-- Safety-related system notices (kind 'system', 'invite') are always delivered.
create or replace function public.filter_notification()
returns trigger language plpgsql security definer set search_path = public as $$
declare p public.notification_preferences;
begin
  select * into p from public.notification_preferences where user_id = new.user_id;
  if not found then return new; end if;
  if (new.kind = 'message' and not p.messages) or (new.kind = 'appointment' and not p.appointments)
     or (new.kind = 'community' and not p.community) or (new.kind = 'subscription' and not p.subscription)
     or (new.kind = 'verification' and not p.verification) or (new.kind = 'reminder' and not p.reminders) then
    return null;
  end if;
  return new;
end $$;
create trigger filter_notification before insert on public.notifications for each row execute function public.filter_notification();
revoke execute on function public.filter_notification() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Conversations
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.users(id) on delete cascade,
  specialist_id uuid not null references public.specialists(id) on delete cascade,
  booking_id uuid references public.appointment_bookings(id) on delete set null,
  last_message_at timestamptz,
  last_message_preview text,
  created_at timestamptz not null default now(),
  unique (parent_id, specialist_id)
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('parent', 'professional')),
  display_name text not null,
  last_read_at timestamptz,
  archived boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_participants_user_idx on public.conversation_participants(user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid references public.users(id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  booking_id uuid references public.appointment_bookings(id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index messages_conversation_idx on public.messages(conversation_id, created_at desc);

create table public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) <= 200),
  mime_type text,
  size_bytes bigint check (size_bytes <= 10485760),
  created_at timestamptz not null default now()
);
create index message_attachments_message_idx on public.message_attachments(message_id);

create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reporter_id uuid not null references public.users(id) on delete cascade,
  reason text not null check (reason in ('harassment', 'spam', 'inappropriate', 'unsafe_advice', 'privacy', 'other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'actioned', 'dismissed')),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  admin_note text check (char_length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);

create table public.message_blocks (
  blocker_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.message_attachments enable row level security;
alter table public.message_reports enable row level security;
alter table public.message_blocks enable row level security;

create or replace function public.is_conversation_participant(p_conversation uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_participants p where p.conversation_id = p_conversation and p.user_id = auth.uid());
$$;

create policy conversations_select on public.conversations for select to authenticated using (public.is_conversation_participant(id));
create policy conversation_participants_select on public.conversation_participants for select to authenticated using (public.is_conversation_participant(conversation_id));
create policy messages_select on public.messages for select to authenticated using (public.is_conversation_participant(conversation_id));
create policy message_attachments_select on public.message_attachments for select to authenticated using (public.is_conversation_participant(conversation_id));
create policy message_reports_select on public.message_reports for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
create policy message_blocks_select on public.message_blocks for select to authenticated using (blocker_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
create or replace function public.messages_blocked(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.message_blocks where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a));
$$;
revoke execute on function public.messages_blocked(uuid, uuid) from public, anon, authenticated;

-- Opens (or returns) the conversation between a parent and a professional.
-- Allowed only when they already have a booking, an in-app request or a record share.
create or replace function public.open_conversation(p_specialist uuid, p_parent uuid default null, p_booking uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_sp public.specialists;
  v_parent uuid;
  v_id uuid;
  v_pname text;
begin
  if auth.uid() is null then raise exception 'Forbidden'; end if;
  select * into v_sp from public.specialists where id = p_specialist;
  if not found or v_sp.user_id is null then raise exception 'MESSAGING_NOT_AVAILABLE'; end if;
  if v_sp.user_id = auth.uid() then
    v_parent := p_parent;           -- professional starting with a parent
  else
    v_parent := auth.uid();         -- parent starting with a professional
    if not public.specialist_listed(p_specialist) then raise exception 'MESSAGING_NOT_AVAILABLE'; end if;
  end if;
  if v_parent is null or v_parent = v_sp.user_id then raise exception 'Forbidden'; end if;
  if not (
    exists (select 1 from public.appointment_bookings b where b.parent_id = v_parent and b.specialist_id = p_specialist)
    or exists (select 1 from public.appointment_requests r where r.parent_id = v_parent and r.specialist_id = p_specialist and r.channel = 'in_app')
    or exists (select 1 from public.child_record_shares s where s.owner_id = v_parent and s.specialist_id = p_specialist)
  ) then raise exception 'NO_RELATIONSHIP'; end if;
  if p_booking is not null and not exists (select 1 from public.appointment_bookings b where b.id = p_booking and b.parent_id = v_parent and b.specialist_id = p_specialist) then
    raise exception 'Forbidden';
  end if;

  select id into v_id from public.conversations where parent_id = v_parent and specialist_id = p_specialist;
  if v_id is null then
    insert into public.conversations (parent_id, specialist_id, booking_id) values (v_parent, p_specialist, p_booking) returning id into v_id;
    select coalesce(nullif(display_name, ''), 'Parent') into v_pname from public.parent_profiles where user_id = v_parent;
    insert into public.conversation_participants (conversation_id, user_id, role, display_name) values
      (v_id, v_parent, 'parent', coalesce(v_pname, 'Parent')),
      (v_id, v_sp.user_id, 'professional', v_sp.full_name);
  elsif p_booking is not null then
    update public.conversations set booking_id = p_booking where id = v_id;
  end if;
  return v_id;
end $$;

create or replace function public.send_message(p_conversation uuid, p_body text, p_booking uuid default null,
  p_attachment_path text default null, p_attachment_name text default null, p_attachment_mime text default null, p_attachment_size bigint default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_other uuid;
  v_id uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_name text;
  c public.conversations;
begin
  if not public.is_conversation_participant(p_conversation) then raise exception 'Forbidden'; end if;
  select * into c from public.conversations where id = p_conversation;
  select user_id into v_other from public.conversation_participants where conversation_id = p_conversation and user_id <> auth.uid() limit 1;
  if public.messages_blocked(auth.uid(), v_other) then raise exception 'BLOCKED'; end if;
  if v_body = '' and p_attachment_path is null then raise exception 'EMPTY_MESSAGE'; end if;
  if v_body = '' then v_body := '📎 ' || coalesce(p_attachment_name, 'Attachment'); end if;
  if (select count(*) from public.messages m where m.sender_id = auth.uid() and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'MESSAGE_RATE_LIMIT';
  end if;
  if p_booking is not null and not exists (select 1 from public.appointment_bookings b where b.id = p_booking
      and b.parent_id = c.parent_id and b.specialist_id = c.specialist_id) then
    raise exception 'Forbidden';
  end if;
  if p_attachment_path is not null and split_part(p_attachment_path, '/', 1) <> p_conversation::text then
    raise exception 'INVALID_ATTACHMENT';
  end if;

  insert into public.messages (conversation_id, sender_id, body, booking_id) values (p_conversation, auth.uid(), v_body, p_booking) returning id into v_id;
  if p_attachment_path is not null then
    insert into public.message_attachments (message_id, conversation_id, storage_path, file_name, mime_type, size_bytes)
    values (v_id, p_conversation, p_attachment_path, left(coalesce(p_attachment_name, 'file'), 200), p_attachment_mime, p_attachment_size);
  end if;
  update public.conversations set last_message_at = now(), last_message_preview = left(v_body, 120) where id = p_conversation;
  update public.conversation_participants set last_read_at = now(), archived = false where conversation_id = p_conversation and user_id = auth.uid();
  update public.conversation_participants set archived = false where conversation_id = p_conversation and user_id = v_other;

  -- One message notification per conversation until it is read (no flood).
  select display_name into v_name from public.conversation_participants where conversation_id = p_conversation and user_id = auth.uid();
  if v_other is not null and not exists (select 1 from public.notifications n where n.user_id = v_other and n.kind = 'message'
      and n.read_at is null and n.link = '/messages/' || p_conversation) then
    insert into public.notifications (user_id, kind, title, body, link)
    values (v_other, 'message', 'New message from ' || v_name, left(v_body, 140), '/messages/' || p_conversation);
  end if;
  return v_id;
end $$;

create or replace function public.mark_conversation_read(p_conversation uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_conversation_participant(p_conversation) then raise exception 'Forbidden'; end if;
  update public.conversation_participants set last_read_at = now() where conversation_id = p_conversation and user_id = auth.uid();
  update public.notifications set read_at = now() where user_id = auth.uid() and kind = 'message' and read_at is null and link = '/messages/' || p_conversation;
end $$;

create or replace function public.set_conversation_archived(p_conversation uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_conversation_participant(p_conversation) then raise exception 'Forbidden'; end if;
  update public.conversation_participants set archived = p_archived where conversation_id = p_conversation and user_id = auth.uid();
end $$;

create or replace function public.my_unread_messages()
returns table (conversation_id uuid, unread int) language sql stable security definer set search_path = public as $$
  select p.conversation_id, count(m.id)::int
  from public.conversation_participants p
  join public.messages m on m.conversation_id = p.conversation_id and m.sender_id is distinct from auth.uid()
    and m.created_at > coalesce(p.last_read_at, '-infinity') and m.deleted_at is null
  where p.user_id = auth.uid()
  group by p.conversation_id;
$$;

-- Delete own message (content is removed; a placeholder stays so the thread makes sense).
create or replace function public.delete_message(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.messages set body = 'Message deleted', deleted_at = now()
  where id = p_message and sender_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'Forbidden'; end if;
  delete from public.message_attachments where message_id = p_message;
end $$;

create or replace function public.report_message(p_message uuid, p_reason text, p_details text)
returns void language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message;
  if not found or not public.is_conversation_participant(m.conversation_id) then raise exception 'Forbidden'; end if;
  if m.sender_id = auth.uid() then raise exception 'CANNOT_REPORT_OWN'; end if;
  insert into public.message_reports (message_id, conversation_id, reporter_id, reason, details)
  values (p_message, m.conversation_id, auth.uid(), p_reason, nullif(btrim(coalesce(p_details, '')), ''))
  on conflict (message_id, reporter_id) do nothing;
  insert into public.notifications (user_id, kind, title, body, link)
  select u.id, 'system', 'Message reported', 'A message was reported (' || p_reason || '). Review it in the admin dashboard.', '/admin?tab=messages'
  from public.users u where u.app_role = 'admin' and not u.disabled;
end $$;

create or replace function public.block_messages(p_user uuid, p_block boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_user = auth.uid() then raise exception 'Forbidden'; end if;
  if not exists (select 1 from public.conversation_participants a join public.conversation_participants b on a.conversation_id = b.conversation_id
      where a.user_id = auth.uid() and b.user_id = p_user) then raise exception 'Forbidden'; end if;
  if p_block then
    insert into public.message_blocks (blocker_id, blocked_id) values (auth.uid(), p_user) on conflict do nothing;
  else
    delete from public.message_blocks where blocker_id = auth.uid() and blocked_id = p_user;
  end if;
end $$;

-- Admin review of a reported message. A written reason is required and logged.
-- Returns only the reported message and the few messages right before it.
create or replace function public.admin_review_message_report(p_report uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.message_reports; m public.messages;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'REASON_REQUIRED'; end if;
  select * into r from public.message_reports where id = p_report;
  if not found then raise exception 'Not found'; end if;
  select * into m from public.messages where id = r.message_id;
  insert into public.audit_logs (actor_id, action, table_name, record_id, details)
  values (auth.uid(), 'admin_view', 'messages', r.message_id, jsonb_build_object('report_id', p_report, 'reason', btrim(p_reason)));
  return jsonb_build_object(
    'message', jsonb_build_object('id', m.id, 'body', m.body, 'created_at', m.created_at,
      'sender_role', (select role from public.conversation_participants where conversation_id = m.conversation_id and user_id = m.sender_id)),
    'context', coalesce((select jsonb_agg(jsonb_build_object('body', x.body, 'created_at', x.created_at,
        'sender_role', (select role from public.conversation_participants where conversation_id = x.conversation_id and user_id = x.sender_id)) order by x.created_at)
      from (select * from public.messages where conversation_id = m.conversation_id and created_at < m.created_at order by created_at desc limit 5) x), '[]'));
end $$;

create or replace function public.admin_resolve_message_report(p_report uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_status not in ('reviewed', 'actioned', 'dismissed') then raise exception 'INVALID_STATUS'; end if;
  update public.message_reports set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), ''), reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_report;
  if p_status = 'actioned' then
    update public.messages set body = 'Message removed by LittleSteps moderators', deleted_at = now()
    where id = (select message_id from public.message_reports where id = p_report);
  end if;
end $$;

revoke execute on function public.is_conversation_participant(uuid), public.open_conversation(uuid, uuid, uuid),
  public.send_message(uuid, text, uuid, text, text, text, bigint), public.mark_conversation_read(uuid), public.set_conversation_archived(uuid, boolean),
  public.my_unread_messages(), public.delete_message(uuid), public.report_message(uuid, text, text), public.block_messages(uuid, boolean),
  public.admin_review_message_report(uuid, text), public.admin_resolve_message_report(uuid, text, text) from public, anon;
grant execute on function public.is_conversation_participant(uuid), public.open_conversation(uuid, uuid, uuid),
  public.send_message(uuid, text, uuid, text, text, text, bigint), public.mark_conversation_read(uuid), public.set_conversation_archived(uuid, boolean),
  public.my_unread_messages(), public.delete_message(uuid), public.report_message(uuid, text, text), public.block_messages(uuid, boolean),
  public.admin_review_message_report(uuid, text), public.admin_resolve_message_report(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Attachments (private bucket, participants only)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('message-attachments', 'message-attachments', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy message_attachments_obj_select on storage.objects for select to authenticated using (
  bucket_id = 'message-attachments' and public.is_conversation_participant(public.try_uuid((storage.foldername(name))[1])));
create policy message_attachments_obj_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'message-attachments' and public.is_conversation_participant(public.try_uuid((storage.foldername(name))[1])));

-- ---------------------------------------------------------------------------
-- Realtime (RLS still decides who receives each row)
-- ---------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.conversation_participants;
  end if;
end $$;
