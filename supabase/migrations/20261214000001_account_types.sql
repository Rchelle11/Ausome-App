-- Separate Parent and Professional accounts on one platform.
--   * Every account has one primary role in public.users.app_role:
--     parent | professional | reviewer | admin ('therapist' kept for older rows).
--   * Sign-up chooses parent or professional only. Anything else (including
--     "admin") becomes parent; staff roles are granted by an admin only.
--   * Users still cannot change their own role (protect_user_fields).
--   * Only parents create child profiles; only professionals (or admins)
--     create specialist listings. Enforced here, not just in the app.

alter table public.users drop constraint if exists users_app_role_check;
alter table public.users add constraint users_app_role_check
  check (app_role in ('parent', 'professional', 'therapist', 'reviewer', 'admin'));

-- Parent onboarding (existing accounts are treated as already onboarded)
alter table public.parent_profiles add column if not exists onboarding_completed boolean not null default false;
update public.parent_profiles set onboarding_completed = true where not onboarding_completed;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role text := case when v_meta ->> 'account_type' = 'professional' then 'professional' else 'parent' end;
  v_phone text := left(nullif(btrim(coalesce(v_meta ->> 'phone', '')), ''), 40);
begin
  insert into public.users (id, email, app_role) values (new.id, coalesce(new.email, ''), v_role)
  on conflict (id) do nothing;
  -- Account preferences (name, language, phone) for every account type
  insert into public.parent_profiles (user_id, display_name, language, phone)
  values (
    new.id,
    left(coalesce(nullif(btrim(v_meta ->> 'display_name'), ''), split_part(coalesce(new.email, ''), '@', 1)), 80),
    case when v_meta ->> 'language' = 'fil' then 'fil' else 'en' end,
    v_phone
  )
  on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- The signed-in user's role (null when signed out or disabled)
create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public as $$
  select u.app_role from public.users u where u.id = auth.uid() and not u.disabled;
$$;
revoke execute on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

-- Only parent accounts create child profiles
create policy child_insert_parent_accounts on public.child_profiles as restrictive for insert to authenticated
  with check (public.current_app_role() = 'parent');

-- Only professional accounts (or admins) create specialist listings
create policy specialists_insert_professional_accounts on public.specialists as restrictive for insert to authenticated
  with check (public.current_app_role() in ('professional', 'admin'));

-- Professions are public reference data (shown on the professional sign-up form)
create policy specialist_categories_public on public.specialist_categories for select to anon using (true);

-- Admins assign roles, including staff roles, only to known values
create or replace function public.admin_set_user(p_user uuid, p_role text, p_tier text, p_disabled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_role not in ('parent', 'professional', 'reviewer', 'admin') then raise exception 'Invalid role'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'Admins cannot remove their own admin role'; end if;
  if p_tier not in ('free', 'plus') then raise exception 'Invalid plan'; end if;
  update public.users set app_role = p_role, subscription_tier = p_tier, disabled = p_disabled where id = p_user;
end $$;
revoke execute on function public.admin_set_user(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_set_user(uuid, text, text, boolean) to authenticated;

-- Professional profile: years of practice (self-reported, shown on the listing)
alter table public.specialists add column if not exists years_experience int
  check (years_experience is null or years_experience between 0 and 70);
