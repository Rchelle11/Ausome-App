-- Staff roles for the Admin Portal.
--   admin    full access (unchanged)
--   manager  everything an admin does, except managing admin and manager accounts
--   reviewer shown as "Editor": content and community moderation (unchanged)
--   viewer   read-only: may read what admins read, may change nothing
--
-- Viewers are enforced by the database, not the screens: is_admin()/is_staff() are true
-- for a viewer only inside a READ ONLY transaction. The API runs reads (GET) read-only and
-- every write read-write, so a viewer passes read checks and fails every write check, and
-- even a write attempted inside a read-only transaction is refused by PostgreSQL itself.

alter table public.users drop constraint if exists users_app_role_check;
alter table public.users add constraint users_app_role_check
  check (app_role in ('parent', 'professional', 'therapist', 'reviewer', 'manager', 'viewer', 'admin'));

create or replace function public.tx_read_only()
returns boolean language sql stable as $$
  select coalesce(current_setting('transaction_read_only', true), 'off') = 'on';
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = auth.uid() and not u.disabled
    and (u.app_role in ('admin', 'manager') or (u.app_role = 'viewer' and public.tx_read_only())));
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = auth.uid() and not u.disabled
    and (u.app_role in ('admin', 'manager', 'reviewer') or (u.app_role = 'viewer' and public.tx_read_only())));
$$;

-- Only full admins manage admin and manager accounts
create or replace function public.is_full_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = auth.uid() and u.app_role = 'admin' and not u.disabled);
$$;
revoke execute on function public.is_full_admin() from public, anon;
grant execute on function public.is_full_admin() to authenticated;

create or replace function public.admin_set_user(p_user uuid, p_role text, p_tier text, p_disabled boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_current text;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_role not in ('parent', 'professional', 'reviewer', 'manager', 'viewer', 'admin') then raise exception 'Invalid role'; end if;
  if p_tier not in ('free', 'plus') then raise exception 'Invalid plan'; end if;
  select app_role into v_current from public.users where id = p_user;
  if v_current is null then raise exception 'Not found'; end if;
  if p_user = auth.uid() and p_role <> v_current then raise exception 'You cannot change your own role'; end if;
  if not public.is_full_admin() and (v_current in ('admin', 'manager') or p_role in ('admin', 'manager')) then
    raise exception 'Only an admin can manage admin and manager accounts';
  end if;
  update public.users set app_role = p_role, subscription_tier = p_tier, disabled = p_disabled where id = p_user;
end $$;
revoke execute on function public.admin_set_user(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_set_user(uuid, text, text, boolean) to authenticated;
