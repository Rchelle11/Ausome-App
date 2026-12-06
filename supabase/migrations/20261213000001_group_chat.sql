-- Parent Circle group chat.
-- Every active member of a group is in that group's chat, like a Messenger group:
-- joining adds you (with a "joined" notice), leaving removes you.
--   * Only active group members read it; only Plus members who can participate send.
--   * Text is screened with the same rules as posts; risky messages are not sent.
--   * Authors delete their own messages; staff and group moderators remove others'.
--   * Blocked members' messages are hidden from each other.

create table public.community_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  author_id uuid not null references public.community_members(user_id) on delete cascade,
  -- joined / left: automatic notices; body holds the member's display name
  kind text not null default 'text' check (kind in ('text', 'joined', 'left')),
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'published' check (status in ('published', 'removed')),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index community_group_messages_group_idx on public.community_group_messages(group_id, created_at desc);
create index community_group_messages_author_idx on public.community_group_messages(author_id, created_at desc);

alter table public.community_group_members add column last_read_at timestamptz;

-- Trusted code paths (the RPCs below) may also update memberships
create or replace function public.community_group_members_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_policy text;
begin
  if tg_op = 'UPDATE' and public.community_internal() then
    new.group_id := old.group_id;
    new.user_id := old.user_id;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not public.is_staff() then
      select join_policy into v_policy from public.community_groups where id = new.group_id;
      new.status := case when v_policy = 'open' then 'active' else 'pending' end;
      new.role := 'member';
    end if;
  elsif not public.is_staff() and not public.community_is_group_moderator(old.group_id) then
    raise exception 'Forbidden';
  else
    new.group_id := old.group_id;
    new.user_id := old.user_id;
    if not public.is_staff() then new.role := old.role; end if;
  end if;
  return new;
end $$;

create or replace function public.community_group_messages_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_reason text;
begin
  if public.community_internal() then return new; end if;
  if tg_op = 'UPDATE' then raise exception 'Forbidden'; end if;
  new.author_id := auth.uid();
  new.kind := 'text';
  new.status := 'published';
  new.deleted_at := null;
  new.created_at := now();
  new.body := btrim(new.body);
  if (select count(*) from public.community_group_messages
      where author_id = new.author_id and kind = 'text' and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'COMMUNITY_RATE_LIMIT';
  end if;
  v_reason := public.community_screen_text(new.body);
  if v_reason is not null then raise exception 'CHAT_SCREENED:%', v_reason; end if;
  return new;
end $$;
create trigger community_group_messages_guard before insert or update on public.community_group_messages
  for each row execute function public.community_group_messages_guard();

-- "Joined" / "left" notices when a membership becomes active or ends
create or replace function public.community_group_members_chat_notice()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_prev text := coalesce(current_setting('littlesteps.internal', true), '');
  v_name text;
  v_kind text;
  v_group uuid;
  v_user uuid;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'active' then return null; end if;
    v_kind := 'left'; v_group := old.group_id; v_user := old.user_id;
  elsif new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    v_kind := 'joined'; v_group := new.group_id; v_user := new.user_id;
  else
    return null;
  end if;
  -- Skip when the group or the member is being deleted
  if not exists (select 1 from public.community_groups where id = v_group) then return null; end if;
  select display_name into v_name from public.community_members where user_id = v_user;
  if v_name is null then return null; end if;
  perform set_config('littlesteps.internal', 'on', true);
  insert into public.community_group_messages (group_id, author_id, kind, body) values (v_group, v_user, v_kind, v_name);
  perform set_config('littlesteps.internal', v_prev, true);
  return null;
end $$;
create trigger community_group_members_chat_notice after insert or update or delete on public.community_group_members
  for each row execute function public.community_group_members_chat_notice();

-- ---------------------------------------------------------------------------
-- Actions
-- ---------------------------------------------------------------------------
create or replace function public.community_delete_group_message(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('littlesteps.internal', 'on', true);
  update public.community_group_messages set body = 'Message deleted', deleted_at = now()
  where id = p_message and author_id = auth.uid() and kind = 'text' and deleted_at is null;
  if not found then raise exception 'Forbidden'; end if;
  perform set_config('littlesteps.internal', '', true);
end $$;

create or replace function public.community_remove_group_message(p_message uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare m public.community_group_messages;
begin
  select * into m from public.community_group_messages where id = p_message;
  if m.id is null then raise exception 'Not found'; end if;
  if not (public.is_staff() or public.community_is_group_moderator(m.group_id)) then raise exception 'Forbidden'; end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.community_group_messages set status = 'removed', body = 'Removed by a moderator' where id = p_message;
  -- Keep the original text for the moderation log (staff-only)
  insert into public.community_moderation_actions (moderator_id, action, target_user_id, reason)
  values (auth.uid(), 'remove_group_message', m.author_id,
          left(coalesce(nullif(btrim(p_reason), ''), 'No reason given') || ' | message: ' || m.body, 2000));
  perform set_config('littlesteps.internal', '', true);
end $$;

create or replace function public.community_mark_group_read(p_group uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('littlesteps.internal', 'on', true);
  update public.community_group_members set last_read_at = now()
  where group_id = p_group and user_id = auth.uid() and status = 'active';
  perform set_config('littlesteps.internal', '', true);
end $$;

-- Unread chat messages per group the signed-in member belongs to
create or replace function public.community_group_chat_unread()
returns table (group_id uuid, unread bigint)
language sql stable security definer set search_path = public as $$
  select m.group_id,
    (select count(*) from public.community_group_messages x
     where x.group_id = m.group_id and x.kind = 'text' and x.deleted_at is null and x.status = 'published'
       and x.author_id <> auth.uid() and x.created_at > coalesce(m.last_read_at, m.created_at)
       and not public.community_blocked_between(x.author_id))
  from public.community_group_members m
  where m.user_id = auth.uid() and m.status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.community_group_messages enable row level security;
create policy cgmsg_select on public.community_group_messages for select using (
  public.is_staff()
  or (public.community_is_group_member(group_id)
      and (author_id = auth.uid() or not public.community_blocked_between(author_id))));
create policy cgmsg_insert on public.community_group_messages for insert with check (
  author_id = auth.uid()
  and kind = 'text'
  and public.community_can_participate()
  and public.community_has_plus()
  and public.community_is_group_member(group_id));
-- No update or delete policies: changes go through the functions above.

revoke execute on function public.community_group_messages_guard(), public.community_group_members_chat_notice()
  from public, anon, authenticated;
revoke execute on function public.community_delete_group_message(uuid), public.community_remove_group_message(uuid, text),
  public.community_mark_group_read(uuid), public.community_group_chat_unread() from public, anon;
grant execute on function public.community_delete_group_message(uuid), public.community_remove_group_message(uuid, text),
  public.community_mark_group_read(uuid), public.community_group_chat_unread() to authenticated;

-- Live updates in the app (Realtime applies the select policy per subscriber)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.community_group_messages;
  end if;
end $$;
