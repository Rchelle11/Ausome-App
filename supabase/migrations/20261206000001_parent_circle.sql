-- Parent Circle: an optional community for parents.
--
-- Principles enforced here (not only in the UI):
--   * Opt-in. Nothing is visible until a parent joins and accepts the guidelines.
--   * Group discussions are visible to group members only.
--   * Professional badges exist only after an administrator verifies credentials.
--   * New text is screened; risky posts wait for human review instead of going live.
--   * Rate limits and duplicate checks slow down spam.
--   * Blocking hides content in both directions and stops replies.
--   * There is no direct messaging at all.
--   * Every moderation decision is logged.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.community_members (
  user_id uuid primary key references public.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  accepted_guidelines_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'suspended')),
  suspended_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.community_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en text not null,
  name_fil text not null,
  emoji text not null default '💬',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.community_groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en text not null,
  name_fil text not null,
  description_en text not null default '',
  description_fil text not null default '',
  emoji text not null default '👥',
  -- open: anyone in Parent Circle can join; request: a moderator approves
  join_policy text not null default 'open' check (join_policy in ('open', 'request')),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.community_group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.community_groups(id) on delete cascade,
  user_id uuid not null references public.community_members(user_id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'moderator')),
  status text not null default 'active' check (status in ('active', 'pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, user_id)
);
create index community_group_members_user_idx on public.community_group_members(user_id);

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.community_members(user_id) on delete cascade,
  category_id uuid references public.community_categories(id) on delete set null,
  group_id uuid references public.community_groups(id) on delete cascade,
  post_type text not null default 'post' check (post_type in ('post', 'question', 'professional')),
  title text check (title is null or char_length(title) between 1 and 160),
  body text not null check (char_length(body) between 1 and 5000),
  image_path text,
  image_consent boolean not null default false,
  status text not null default 'published' check (status in ('published', 'pending_review', 'removed')),
  moderation_note text,
  is_seed boolean not null default false,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (image_path is null or image_consent)
);
create index community_posts_feed_idx on public.community_posts(created_at desc) where status = 'published';
create index community_posts_category_idx on public.community_posts(category_id, created_at desc);
create index community_posts_group_idx on public.community_posts(group_id, created_at desc);
create index community_posts_author_idx on public.community_posts(author_id, created_at desc);
create index community_posts_type_idx on public.community_posts(post_type, created_at desc);
create index community_posts_status_idx on public.community_posts(status) where status <> 'published';

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references public.community_members(user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  status text not null default 'published' check (status in ('published', 'pending_review', 'removed')),
  moderation_note text,
  is_seed boolean not null default false,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index community_comments_post_idx on public.community_comments(post_id, created_at);
create index community_comments_author_idx on public.community_comments(author_id, created_at desc);

create table public.community_reactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.community_members(user_id) on delete cascade,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  kind text not null check (kind in ('love', 'hug', 'helpful')),
  created_at timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null))
);
create unique index community_reactions_post_uniq on public.community_reactions(user_id, post_id, kind) where post_id is not null;
create unique index community_reactions_comment_uniq on public.community_reactions(user_id, comment_id, kind) where comment_id is not null;
create index community_reactions_post_idx on public.community_reactions(post_id);
create index community_reactions_comment_idx on public.community_reactions(comment_id);

create table public.community_saved_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.community_members(user_id) on delete cascade,
  post_id uuid not null references public.community_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, post_id)
);

create table public.community_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.community_members(user_id) on delete cascade,
  blocked_id uuid not null references public.community_members(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index community_blocks_blocked_idx on public.community_blocks(blocked_id);

create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  -- null = raised automatically by the screening rules
  reporter_id uuid references public.users(id) on delete set null,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.community_comments(id) on delete cascade,
  reported_user_id uuid references public.users(id) on delete cascade,
  reason text not null check (reason in (
    'harassment', 'discrimination', 'medical_advice', 'dangerous_treatment', 'fake_professional',
    'child_privacy', 'personal_info', 'spam', 'self_harm', 'child_safety', 'auto_flag', 'other')),
  details text check (details is null or char_length(details) <= 1000),
  priority text not null default 'normal' check (priority in ('normal', 'urgent')),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_by uuid references public.users(id) on delete set null,
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (post_id is not null or comment_id is not null or reported_user_id is not null)
);
create index community_reports_queue_idx on public.community_reports(status, priority, created_at);
create index community_reports_post_idx on public.community_reports(post_id);
create index community_reports_comment_idx on public.community_reports(comment_id);
create unique index community_reports_once_post on public.community_reports(reporter_id, post_id) where post_id is not null and comment_id is null and status = 'open';
create unique index community_reports_once_comment on public.community_reports(reporter_id, comment_id) where comment_id is not null and status = 'open';

create table public.professional_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.community_members(user_id) on delete cascade,
  profession text not null check (profession in (
    'speech_language_pathologist', 'occupational_therapist', 'child_psychologist',
    'developmental_pediatrician', 'special_education')),
  bio text check (bio is null or char_length(bio) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected', 'revoked')),
  verified_at timestamptz,
  verified_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.professional_verifications (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professional_profiles(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  profession text not null,
  full_name text not null check (char_length(full_name) between 3 and 120),
  license_type text not null check (char_length(license_type) between 2 and 120),
  license_number text not null check (char_length(license_number) between 2 and 60),
  issuing_body text not null check (char_length(issuing_body) between 2 and 120),
  document_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer_id uuid references public.users(id) on delete set null,
  reviewer_notes text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index professional_verifications_status_idx on public.professional_verifications(status, created_at);

create table public.community_moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid references public.users(id) on delete set null,
  action text not null,
  target_post_id uuid references public.community_posts(id) on delete set null,
  target_comment_id uuid references public.community_comments(id) on delete set null,
  target_user_id uuid references public.users(id) on delete set null,
  report_id uuid references public.community_reports(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index community_moderation_actions_created_idx on public.community_moderation_actions(created_at desc);

do $$
declare t text;
begin
  foreach t in array array['community_members', 'community_categories', 'community_groups', 'community_group_members',
    'community_posts', 'community_comments', 'community_reports', 'professional_profiles', 'professional_verifications']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Access helpers (security definer: they read membership tables without
-- recursive RLS evaluation)
-- ---------------------------------------------------------------------------
-- True inside trusted server-side code paths (moderation RPCs, escalation,
-- maintenance with no signed-in user). The flag is transaction-local and can
-- only be set inside security definer functions.
create or replace function public.community_internal()
returns boolean language sql stable set search_path = public as $$
  select auth.uid() is null or coalesce(current_setting('littlesteps.internal', true), '') = 'on';
$$;

create or replace function public.community_is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_members m where m.user_id = auth.uid());
$$;

-- Joined, not suspended, account not disabled
create or replace function public.community_can_participate()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.community_members m join public.users u on u.id = m.user_id
    where m.user_id = auth.uid() and not u.disabled
      and (m.status = 'active' or (m.suspended_until is not null and m.suspended_until < now())));
$$;

create or replace function public.community_is_group_member(p_group uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_group_members g
                 where g.group_id = p_group and g.user_id = auth.uid() and g.status = 'active');
$$;

create or replace function public.community_is_group_moderator(p_group uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_group_members g
                 where g.group_id = p_group and g.user_id = auth.uid() and g.status = 'active' and g.role = 'moderator');
$$;

create or replace function public.community_blocked_between(p_other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_blocks b
                 where (b.blocker_id = auth.uid() and b.blocked_id = p_other)
                    or (b.blocker_id = p_other and b.blocked_id = auth.uid()));
$$;

create or replace function public.community_is_verified_professional(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.professional_profiles p where p.user_id = p_user and p.status = 'verified');
$$;

-- Member counts per group, without exposing who the members are
create or replace function public.community_group_stats()
returns table (group_id uuid, member_count bigint, post_count bigint)
language sql stable security definer set search_path = public as $$
  select g.id,
    (select count(*) from public.community_group_members m where m.group_id = g.id and m.status = 'active'),
    (select count(*) from public.community_posts p where p.group_id = g.id and p.status = 'published')
  from public.community_groups g
  where public.community_is_member() or public.is_staff();
$$;

-- ---------------------------------------------------------------------------
-- Screening: returns a reason when text needs a human look before going live.
-- Kept in step with src/lib/community/screen.ts (which warns the writer early).
-- ---------------------------------------------------------------------------
create or replace function public.community_screen_text(p_text text)
returns text language plpgsql immutable set search_path = public as $$
declare
  t text := lower(coalesce(p_text, ''));
begin
  -- Dangerous or unproven "cures"
  if t ~ '(miracle mineral|chlorine dioxide|\mmms\M|\mcd protocol|chelation|turpentine|kerosene|bleach (enema|bath|protocol)|parasite cleanse|cure[sd]? (his |her |their |my |your )?autism|gamot sa autism|lunas sa autism)' then
    return 'dangerous_treatment';
  end if;
  -- Medication doses
  if t ~ '\m\d+(\.\d+)?\s?(mg|mcg|ml|iu|drops|patak)\M' then
    return 'medication_dose';
  end if;
  -- Diagnosing someone else's child
  if t ~ '((your|ur|her|his|their|yung|ang) (child|son|daughter|kid|baby|anak)[^.!?]{0,40}\m(has|have|is|ay|may) (definitely |probably |clearly |surely )?(autism|autistic|adhd|asd|apraxia|sensory processing disorder|spd)\M)|(sounds like|looks like|parang|mukhang) (autism|adhd|asd|apraxia)\M|(definitely|clearly|obviously|siguradong) (autistic|has autism|may autism|adhd)' then
    return 'possible_diagnosis';
  end if;
  -- Personal contact details (phone numbers, e-mail addresses)
  if t ~ '(\+?63|\m0)9\d{2}[\s.-]?\d{3}[\s.-]?\d{4}' or t ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then
    return 'personal_info';
  end if;
  -- Link-heavy text
  if (select count(*) from regexp_matches(t, '(https?://|www\.)', 'g')) > 2 then
    return 'too_many_links';
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Guards (triggers)
-- ---------------------------------------------------------------------------
create or replace function public.community_members_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.display_name := btrim(regexp_replace(new.display_name, '\s+', ' ', 'g'));
  -- Professional titles can only appear through a verified badge, never in a name
  if new.display_name ~* '(\m(dr|doc|doctor|doktor|md|slp|ot|therapist|terapist|pediatrician|psychologist|psychiatrist|nurse|rn|licensed|prc|sped teacher|teacher)\M)' then
    raise exception 'PROFESSIONAL_TITLE_NOT_ALLOWED';
  end if;
  if tg_op = 'INSERT' then
    if not (public.is_staff() or public.community_internal()) then
      new.status := 'active';
      new.suspended_until := null;
    end if;
  elsif not (public.is_staff() or public.community_internal()) then
    new.status := old.status;
    new.suspended_until := old.suspended_until;
    new.accepted_guidelines_at := old.accepted_guidelines_at;
    new.user_id := old.user_id;
  end if;
  return new;
end $$;
create trigger community_members_guard before insert or update on public.community_members
  for each row execute function public.community_members_guard();

create or replace function public.community_group_members_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_policy text;
begin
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
create trigger community_group_members_guard before insert or update on public.community_group_members
  for each row execute function public.community_group_members_guard();

-- Opens an automatic report so a moderator sees screened content
create or replace function public.community_auto_report(p_post uuid, p_comment uuid, p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('littlesteps.internal', 'on', true);
  insert into public.community_reports (reporter_id, post_id, comment_id, reported_user_id, reason, details, priority)
  values (null, p_post, p_comment, p_user, 'auto_flag', p_reason,
          case when p_reason = 'dangerous_treatment' then 'urgent' else 'normal' end);
  perform set_config('littlesteps.internal', '', true);
end $$;

create or replace function public.community_posts_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_reason text;
  v_staff boolean := public.is_staff() or public.community_internal();
begin
  if tg_op = 'INSERT' then
    if not v_staff then
      new.author_id := auth.uid();
      new.status := 'published';
      new.moderation_note := null;
      new.is_seed := false;
      new.edited_at := null;
      -- Spam: rate limit and duplicates
      if (select count(*) from public.community_posts where author_id = new.author_id and created_at > now() - interval '30 minutes') >= 8 then
        raise exception 'COMMUNITY_RATE_LIMIT';
      end if;
      if exists (select 1 from public.community_posts where author_id = new.author_id
                 and created_at > now() - interval '24 hours' and lower(body) = lower(new.body)) then
        raise exception 'COMMUNITY_DUPLICATE';
      end if;
    end if;
    if new.post_type = 'professional' and not public.community_is_verified_professional(new.author_id) then
      raise exception 'PROFESSIONAL_ONLY';
    end if;
  else
    if not v_staff then
      new.author_id := old.author_id;
      new.group_id := old.group_id;
      new.post_type := old.post_type;
      new.status := old.status;
      new.moderation_note := old.moderation_note;
      new.is_seed := old.is_seed;
      new.created_at := old.created_at;
      if new.body is distinct from old.body or new.title is distinct from old.title then
        new.edited_at := now();
      end if;
    end if;
  end if;

  -- Images: only in the author's own folder, and only with the consent box ticked
  if new.image_path is not null then
    if split_part(new.image_path, '/', 1) <> new.author_id::text then raise exception 'INVALID_IMAGE'; end if;
    if not new.image_consent then raise exception 'IMAGE_CONSENT_REQUIRED'; end if;
  end if;

  if not v_staff and new.status = 'published' and (tg_op = 'INSERT' or new.body is distinct from old.body or new.title is distinct from old.title) then
    v_reason := public.community_screen_text(coalesce(new.title, '') || ' ' || new.body);
    if v_reason is not null then
      new.status := 'pending_review';
      new.moderation_note := v_reason;
    end if;
  end if;
  return new;
end $$;
create trigger community_posts_guard before insert or update on public.community_posts
  for each row execute function public.community_posts_guard();

create or replace function public.community_posts_after()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending_review' and new.moderation_note is not null
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.community_auto_report(new.id, null, new.author_id, new.moderation_note);
  end if;
  return null;
end $$;
create trigger community_posts_after after insert or update on public.community_posts
  for each row execute function public.community_posts_after();

create or replace function public.community_comments_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_reason text;
  v_staff boolean := public.is_staff() or public.community_internal();
begin
  if tg_op = 'INSERT' then
    if not v_staff then
      new.author_id := auth.uid();
      new.status := 'published';
      new.moderation_note := null;
      new.is_seed := false;
      new.edited_at := null;
      if (select count(*) from public.community_comments where author_id = new.author_id and created_at > now() - interval '10 minutes') >= 15 then
        raise exception 'COMMUNITY_RATE_LIMIT';
      end if;
      if exists (select 1 from public.community_comments where author_id = new.author_id and post_id = new.post_id
                 and created_at > now() - interval '24 hours' and lower(body) = lower(new.body)) then
        raise exception 'COMMUNITY_DUPLICATE';
      end if;
    end if;
  elsif not v_staff then
    new.author_id := old.author_id;
    new.post_id := old.post_id;
    new.status := old.status;
    new.moderation_note := old.moderation_note;
    new.is_seed := old.is_seed;
    new.created_at := old.created_at;
    if new.body is distinct from old.body then new.edited_at := now(); end if;
  end if;

  if not v_staff and new.status = 'published' and (tg_op = 'INSERT' or new.body is distinct from old.body) then
    v_reason := public.community_screen_text(new.body);
    if v_reason is not null then
      new.status := 'pending_review';
      new.moderation_note := v_reason;
    end if;
  end if;
  return new;
end $$;
create trigger community_comments_guard before insert or update on public.community_comments
  for each row execute function public.community_comments_guard();

create or replace function public.community_comments_after()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending_review' and new.moderation_note is not null
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.community_auto_report(new.post_id, new.id, new.author_id, new.moderation_note);
  end if;
  return null;
end $$;
create trigger community_comments_after after insert or update on public.community_comments
  for each row execute function public.community_comments_after();

-- Reports: reporters cannot set triage fields; serious reasons are urgent;
-- three separate reports hide the content until a moderator looks.
create or replace function public.community_reports_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not (public.is_staff() or public.community_internal()) then
      new.reporter_id := auth.uid();
      new.status := 'open';
      new.resolved_by := null; new.resolved_at := null; new.resolution_note := null;
      if new.reason = 'auto_flag' then new.reason := 'other'; end if;
    end if;
    if new.reason in ('child_safety', 'self_harm', 'dangerous_treatment') then new.priority := 'urgent';
    elsif new.reporter_id is not null then new.priority := 'normal'; end if;
    -- Fill in who is being reported
    if new.comment_id is not null then
      select author_id, post_id into new.reported_user_id, new.post_id from public.community_comments where id = new.comment_id;
    elsif new.post_id is not null then
      select author_id into new.reported_user_id from public.community_posts where id = new.post_id;
    end if;
  end if;
  return new;
end $$;
create trigger community_reports_guard before insert on public.community_reports
  for each row execute function public.community_reports_guard();

create or replace function public.community_reports_escalate()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform set_config('littlesteps.internal', 'on', true);
  if new.comment_id is not null then
    if (select count(distinct reporter_id) from public.community_reports
        where comment_id = new.comment_id and status = 'open' and reporter_id is not null) >= 3 then
      update public.community_comments set status = 'pending_review', moderation_note = coalesce(moderation_note, 'multiple_reports')
      where id = new.comment_id and status = 'published';
    end if;
  elsif new.post_id is not null then
    if (select count(distinct reporter_id) from public.community_reports
        where post_id = new.post_id and comment_id is null and status = 'open' and reporter_id is not null) >= 3 then
      update public.community_posts set status = 'pending_review', moderation_note = coalesce(moderation_note, 'multiple_reports')
      where id = new.post_id and status = 'published';
    end if;
  end if;
  perform set_config('littlesteps.internal', '', true);
  return null;
end $$;
create trigger community_reports_escalate after insert on public.community_reports
  for each row execute function public.community_reports_escalate();

create or replace function public.professional_profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.community_internal() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.status := 'pending';
    new.verified_at := null;
    new.verified_by := null;
  else
    new.user_id := old.user_id;
    new.verified_at := old.verified_at;
    new.verified_by := old.verified_by;
    -- Changing profession needs a fresh verification
    if new.profession is distinct from old.profession then
      new.status := 'pending';
      new.verified_at := null;
      new.verified_by := null;
    else
      new.status := old.status;
    end if;
  end if;
  return new;
end $$;
create trigger professional_profiles_guard before insert or update on public.professional_profiles
  for each row execute function public.professional_profiles_guard();

create or replace function public.professional_verifications_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.community_internal() then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.status := 'pending';
    new.reviewer_id := null; new.reviewer_notes := null; new.reviewed_at := null;
    if not exists (select 1 from public.professional_profiles where id = new.professional_id and user_id = auth.uid()) then
      raise exception 'Forbidden';
    end if;
    if new.document_path is not null and split_part(new.document_path, '/', 1) <> auth.uid()::text then
      raise exception 'INVALID_DOCUMENT';
    end if;
    select profession into new.profession from public.professional_profiles where id = new.professional_id;
    perform set_config('littlesteps.internal', 'on', true);
    update public.professional_profiles set status = 'pending' where id = new.professional_id and status in ('rejected', 'revoked');
    perform set_config('littlesteps.internal', '', true);
  end if;
  return new;
end $$;
create trigger professional_verifications_guard before insert on public.professional_verifications
  for each row execute function public.professional_verifications_guard();

-- ---------------------------------------------------------------------------
-- Moderation RPCs (logged)
-- ---------------------------------------------------------------------------
create or replace function public.community_moderate(p_target text, p_id uuid, p_action text, p_reason text default null, p_report uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
  v_post uuid;
begin
  if not public.is_staff() then raise exception 'Forbidden'; end if;
  if p_target not in ('post', 'comment', 'report') or p_action not in ('remove', 'restore', 'dismiss') then
    raise exception 'Invalid moderation action';
  end if;

  if p_target = 'report' then
    update public.community_reports set status = 'dismissed', resolved_by = auth.uid(), resolved_at = now(), resolution_note = p_reason
    where id = p_id and status = 'open';
    insert into public.community_moderation_actions (moderator_id, action, report_id, reason)
    values (auth.uid(), 'dismiss_report', p_id, p_reason);
    return;
  end if;

  if p_target = 'post' then
    update public.community_posts
       set status = case p_action when 'remove' then 'removed' else 'published' end,
           moderation_note = case p_action when 'remove' then coalesce(p_reason, 'removed') else null end
     where id = p_id returning author_id into v_user;
    if not found then raise exception 'Not found'; end if;
    update public.community_reports
       set status = case p_action when 'remove' then 'actioned' else 'dismissed' end,
           resolved_by = auth.uid(), resolved_at = now(), resolution_note = p_reason
     where post_id = p_id and comment_id is null and status = 'open';
    insert into public.community_moderation_actions (moderator_id, action, target_post_id, target_user_id, report_id, reason)
    values (auth.uid(), p_action || '_post', p_id, v_user, p_report, p_reason);
  else
    update public.community_comments
       set status = case p_action when 'remove' then 'removed' else 'published' end,
           moderation_note = case p_action when 'remove' then coalesce(p_reason, 'removed') else null end
     where id = p_id returning author_id, post_id into v_user, v_post;
    if not found then raise exception 'Not found'; end if;
    update public.community_reports
       set status = case p_action when 'remove' then 'actioned' else 'dismissed' end,
           resolved_by = auth.uid(), resolved_at = now(), resolution_note = p_reason
     where comment_id = p_id and status = 'open';
    insert into public.community_moderation_actions (moderator_id, action, target_comment_id, target_post_id, target_user_id, report_id, reason)
    values (auth.uid(), p_action || '_comment', p_id, v_post, v_user, p_report, p_reason);
  end if;
end $$;

-- p_days = 0 lifts a suspension
create or replace function public.community_suspend(p_user uuid, p_days int, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Forbidden'; end if;
  if p_user = auth.uid() then raise exception 'You cannot suspend yourself'; end if;
  if p_days < 0 or p_days > 3650 then raise exception 'Invalid length'; end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.community_members
     set status = case when p_days = 0 then 'active' else 'suspended' end,
         suspended_until = case when p_days = 0 then null else now() + make_interval(days => p_days) end
   where user_id = p_user;
  perform set_config('littlesteps.internal', '', true);
  if not found then raise exception 'Not found'; end if;
  insert into public.community_moderation_actions (moderator_id, action, target_user_id, reason)
  values (auth.uid(), case when p_days = 0 then 'unsuspend_user' else 'suspend_user_' || p_days || 'd' end, p_user, p_reason);
end $$;

-- Only administrators verify professionals
create or replace function public.community_review_professional(p_verification uuid, p_approve boolean, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare v public.professional_verifications;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  select * into v from public.professional_verifications where id = p_verification for update;
  if not found then raise exception 'Not found'; end if;
  if v.user_id = auth.uid() then raise exception 'You cannot verify your own credentials'; end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.professional_verifications
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewer_id = auth.uid(), reviewer_notes = p_notes, reviewed_at = now()
   where id = p_verification;
  update public.professional_profiles
     set status = case when p_approve then 'verified' else 'rejected' end,
         verified_at = case when p_approve then now() else null end,
         verified_by = case when p_approve then auth.uid() else null end
   where id = v.professional_id;
  perform set_config('littlesteps.internal', '', true);
  insert into public.community_moderation_actions (moderator_id, action, target_user_id, reason)
  values (auth.uid(), case when p_approve then 'verify_professional' else 'reject_professional' end, v.user_id, p_notes);
end $$;

create or replace function public.community_revoke_professional(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  perform set_config('littlesteps.internal', 'on', true);
  update public.professional_profiles set status = 'revoked', verified_at = null, verified_by = null where user_id = p_user;
  perform set_config('littlesteps.internal', '', true);
  if not found then raise exception 'Not found'; end if;
  insert into public.community_moderation_actions (moderator_id, action, target_user_id, reason)
  values (auth.uid(), 'revoke_professional', p_user, p_reason);
end $$;

-- Approve or decline a request to join a group (staff or that group's moderators)
create or replace function public.community_review_join(p_membership uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare m public.community_group_members;
begin
  select * into m from public.community_group_members where id = p_membership;
  if not found then raise exception 'Not found'; end if;
  if not (public.is_staff() or public.community_is_group_moderator(m.group_id)) then raise exception 'Forbidden'; end if;
  if p_approve then
    update public.community_group_members set status = 'active' where id = p_membership;
  else
    delete from public.community_group_members where id = p_membership;
  end if;
  insert into public.community_moderation_actions (moderator_id, action, target_user_id, reason)
  values (auth.uid(), case when p_approve then 'approve_group_join' else 'decline_group_join' end, m.user_id, m.group_id::text);
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.community_members enable row level security;
create policy cm_select on public.community_members for select using (
  user_id = auth.uid() or public.community_is_member() or public.is_staff());
create policy cm_insert on public.community_members for insert with check (
  user_id = auth.uid() and accepted_guidelines_at is not null);
create policy cm_update on public.community_members for update using (user_id = auth.uid() or public.is_staff())
  with check (user_id = auth.uid() or public.is_staff());
create policy cm_delete on public.community_members for delete using (user_id = auth.uid());

alter table public.community_categories enable row level security;
create policy cc_select on public.community_categories for select using (auth.uid() is not null);
create policy cc_write on public.community_categories for all using (public.is_admin()) with check (public.is_admin());

alter table public.community_groups enable row level security;
create policy cg_select on public.community_groups for select using (public.community_is_member() or public.is_staff());
create policy cg_write on public.community_groups for all using (public.is_admin()) with check (public.is_admin());

alter table public.community_group_members enable row level security;
create policy cgm_select on public.community_group_members for select using (
  user_id = auth.uid() or public.is_staff() or public.community_is_group_moderator(group_id));
create policy cgm_insert on public.community_group_members for insert with check (
  (user_id = auth.uid() and public.community_can_participate()) or public.is_staff());
create policy cgm_update on public.community_group_members for update using (
  public.is_staff() or public.community_is_group_moderator(group_id));
create policy cgm_delete on public.community_group_members for delete using (
  user_id = auth.uid() or public.is_staff() or public.community_is_group_moderator(group_id));

alter table public.community_posts enable row level security;
create policy cp_select on public.community_posts for select using (
  author_id = auth.uid()
  or public.is_staff()
  or (status = 'published'
      and public.community_is_member()
      and (group_id is null or public.community_is_group_member(group_id))
      and not public.community_blocked_between(author_id)));
create policy cp_insert on public.community_posts for insert with check (
  author_id = auth.uid()
  and public.community_can_participate()
  and (group_id is null or public.community_is_group_member(group_id)));
create policy cp_update on public.community_posts for update using (
  (author_id = auth.uid() and public.community_can_participate()) or public.is_staff())
  with check (author_id = auth.uid() or public.is_staff());
create policy cp_delete on public.community_posts for delete using (author_id = auth.uid() or public.is_admin());

alter table public.community_comments enable row level security;
create policy cco_select on public.community_comments for select using (
  author_id = auth.uid()
  or public.is_staff()
  or (status = 'published'
      and not public.community_blocked_between(author_id)
      and exists (select 1 from public.community_posts p where p.id = post_id)));
create policy cco_insert on public.community_comments for insert with check (
  author_id = auth.uid()
  and public.community_can_participate()
  and exists (select 1 from public.community_posts p
              where p.id = post_id and p.status = 'published' and not public.community_blocked_between(p.author_id)));
create policy cco_update on public.community_comments for update using (
  (author_id = auth.uid() and public.community_can_participate()) or public.is_staff())
  with check (author_id = auth.uid() or public.is_staff());
create policy cco_delete on public.community_comments for delete using (author_id = auth.uid() or public.is_admin());

alter table public.community_reactions enable row level security;
create policy cr_select on public.community_reactions for select using (
  (post_id is not null and exists (select 1 from public.community_posts p where p.id = post_id))
  or (comment_id is not null and exists (select 1 from public.community_comments c where c.id = comment_id)));
create policy cr_insert on public.community_reactions for insert with check (
  user_id = auth.uid() and public.community_can_participate()
  and ((post_id is not null and exists (select 1 from public.community_posts p where p.id = post_id and p.status = 'published'))
    or (comment_id is not null and exists (select 1 from public.community_comments c where c.id = comment_id and c.status = 'published'))));
create policy cr_delete on public.community_reactions for delete using (user_id = auth.uid());

alter table public.community_saved_posts enable row level security;
create policy csp_select on public.community_saved_posts for select using (user_id = auth.uid());
create policy csp_insert on public.community_saved_posts for insert with check (
  user_id = auth.uid() and exists (select 1 from public.community_posts p where p.id = post_id));
create policy csp_delete on public.community_saved_posts for delete using (user_id = auth.uid());

alter table public.community_blocks enable row level security;
create policy cb_select on public.community_blocks for select using (blocker_id = auth.uid() or public.is_staff());
create policy cb_insert on public.community_blocks for insert with check (blocker_id = auth.uid() and public.community_is_member());
create policy cb_delete on public.community_blocks for delete using (blocker_id = auth.uid());

alter table public.community_reports enable row level security;
create policy crep_select on public.community_reports for select using (reporter_id = auth.uid() or public.is_staff());
create policy crep_insert on public.community_reports for insert with check (
  reporter_id = auth.uid() and public.community_is_member()
  and (post_id is null or exists (select 1 from public.community_posts p where p.id = post_id))
  and (comment_id is null or exists (select 1 from public.community_comments c where c.id = comment_id)));
create policy crep_update on public.community_reports for update using (public.is_staff()) with check (public.is_staff());

alter table public.professional_profiles enable row level security;
create policy pp_select on public.professional_profiles for select using (
  user_id = auth.uid() or public.is_admin() or (status = 'verified' and public.community_is_member()));
create policy pp_insert on public.professional_profiles for insert with check (user_id = auth.uid() and public.community_is_member());
create policy pp_update on public.professional_profiles for update using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy pp_delete on public.professional_profiles for delete using (user_id = auth.uid() or public.is_admin());

alter table public.professional_verifications enable row level security;
create policy pv_select on public.professional_verifications for select using (user_id = auth.uid() or public.is_admin());
create policy pv_insert on public.professional_verifications for insert with check (user_id = auth.uid());
-- no update/delete policies: decisions go through community_review_professional()

alter table public.community_moderation_actions enable row level security;
create policy cma_select on public.community_moderation_actions for select using (public.is_staff());
-- written only by the moderation RPCs

-- ---------------------------------------------------------------------------
-- Storage: community images (visible exactly when their post is visible) and
-- private credential documents (applicant and administrators only)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-media', 'community-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
       ('professional-docs', 'professional-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false;

create policy community_media_select on storage.objects for select to authenticated using (
  bucket_id = 'community-media' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.community_posts p where p.image_path = name)));
create policy community_media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'community-media' and (storage.foldername(name))[1] = auth.uid()::text and public.community_can_participate());
create policy community_media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'community-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy professional_docs_select on storage.objects for select to authenticated using (
  bucket_id = 'professional-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy professional_docs_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'professional-docs' and (storage.foldername(name))[1] = auth.uid()::text and public.community_is_member());
create policy professional_docs_delete on storage.objects for delete to authenticated using (
  bucket_id = 'professional-docs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function
  public.community_members_guard(), public.community_group_members_guard(),
  public.community_posts_guard(), public.community_posts_after(),
  public.community_comments_guard(), public.community_comments_after(),
  public.community_reports_guard(), public.community_reports_escalate(),
  public.professional_profiles_guard(), public.professional_verifications_guard(),
  public.community_auto_report(uuid, uuid, uuid, text)
from public, anon, authenticated;

revoke execute on function
  public.community_internal(),
  public.community_is_member(), public.community_can_participate(),
  public.community_is_group_member(uuid), public.community_is_group_moderator(uuid),
  public.community_blocked_between(uuid), public.community_is_verified_professional(uuid),
  public.community_group_stats(), public.community_screen_text(text),
  public.community_moderate(text, uuid, text, text, uuid), public.community_suspend(uuid, int, text),
  public.community_review_professional(uuid, boolean, text), public.community_revoke_professional(uuid, text),
  public.community_review_join(uuid, boolean)
from public, anon;

grant execute on function
  public.community_is_member(), public.community_can_participate(),
  public.community_is_group_member(uuid), public.community_is_group_moderator(uuid),
  public.community_blocked_between(uuid), public.community_is_verified_professional(uuid),
  public.community_group_stats(), public.community_screen_text(text),
  public.community_moderate(text, uuid, text, text, uuid), public.community_suspend(uuid, int, text),
  public.community_review_professional(uuid, boolean, text), public.community_revoke_professional(uuid, text),
  public.community_review_join(uuid, boolean)
to authenticated;
grant execute on function public.community_internal() to authenticated;

-- ---------------------------------------------------------------------------
-- Structure (not content): categories and starter groups
-- ---------------------------------------------------------------------------
insert into public.community_categories (slug, name_en, name_fil, emoji, sort_order) values
  ('autism-support', 'Autism Support', 'Suporta sa Autism', '🧩', 1),
  ('speech-delay', 'Speech Delay', 'Pagkaantala sa Pagsasalita', '🗣️', 2),
  ('sensory-activities', 'Sensory Activities', 'Mga Sensory na Aktibidad', '✨', 3),
  ('parent-support', 'Parent Support', 'Suporta sa Magulang', '💜', 4),
  ('feeding', 'Feeding and Eating', 'Pagpapakain at Pagkain', '🍽️', 5),
  ('behavior-emotions', 'Behavior and Emotional Regulation', 'Kilos at Pagkontrol ng Damdamin', '🌈', 6),
  ('achievements', 'Little Achievements', 'Maliliit na Tagumpay', '🌟', 7),
  ('learning', 'Learning Activities', 'Mga Aktibidad sa Pag-aaral', '📚', 8);

insert into public.community_groups (slug, name_en, name_fil, description_en, description_fil, emoji) values
  ('autism-parents', 'Autism Parents', 'Mga Magulang ng Batang may Autism',
   'Everyday life with an autistic child — share what works and lean on each other.',
   'Pang-araw-araw na buhay kasama ang batang may autism — magbahagi ng epektibo at magdamayan.', '🧩'),
  ('speech-delay-support', 'Speech Delay Support', 'Suporta sa Speech Delay',
   'For families helping a child who is late to talk or uses other ways to communicate.',
   'Para sa mga pamilyang tumutulong sa batang nahuhuli sa pagsasalita o gumagamit ng ibang paraan ng komunikasyon.', '🗣️'),
  ('sensory-activities', 'Sensory Activities', 'Mga Sensory na Aktibidad',
   'Simple sensory play ideas you can do at home.',
   'Mga simpleng ideya ng sensory play na magagawa sa bahay.', '✨'),
  ('feeding-support', 'Feeding Support', 'Suporta sa Pagpapakain',
   'Picky eating, new foods and calm mealtimes.',
   'Pihikan sa pagkain, bagong pagkain at mahinahong oras ng pagkain.', '🍽️'),
  ('parent-encouragement', 'Parent Encouragement', 'Pampalakas-loob sa Magulang',
   'A gentle space for tired parents. You are not alone.',
   'Isang malumanay na lugar para sa pagod na magulang. Hindi ka nag-iisa.', '💜');
