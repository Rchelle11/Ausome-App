-- Platform expansion, phase 4: Free and Plus plans, PayMongo payments.
--  * Plans: free and plus. Existing premium/family accounts become plus.
--  * Child profiles: free 3, plus 10. Existing children are never locked or hidden.
--  * Payments are confirmed only by the server (PayMongo webhook, verified with
--    the webhook secret, then re-checked with PayMongo). The browser can never
--    unlock Plus. No card data is stored: PayMongo hosts the checkout.
--  * Plus is prepaid per month or per year. Renewal is a new payment; we remind
--    the parent before it ends. Cancelling stops reminders; Plus stays until the
--    paid period ends.
--  * Parent Circle: reading is free; posting, commenting, reacting and joining
--    groups need Plus. Verified professionals and staff are never charged.

-- ---------------------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------------------
alter table public.users drop constraint if exists users_subscription_tier_check;
update public.users set subscription_tier = 'plus' where subscription_tier in ('premium', 'family');
alter table public.users add constraint users_subscription_tier_check check (subscription_tier in ('free', 'plus'));

create or replace function public.child_limit_for(p_tier text)
returns int language sql immutable as $$
  select case p_tier when 'plus' then 10 else 3 end;
$$;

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
  v_limit := case v_user.subscription_tier when 'plus' then 300 else 20 end;
  if v_user.ai_messages_used >= v_limit then
    perform set_config('littlesteps.internal', '', true);
    raise exception 'AI_LIMIT_REACHED';
  end if;
  update public.users set ai_messages_used = ai_messages_used + 1 where id = v_user.id;
  perform set_config('littlesteps.internal', '', true);
  return v_limit - v_user.ai_messages_used - 1;
end $$;

create or replace function public.admin_set_user(p_user uuid, p_role text, p_tier text, p_disabled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'Admins cannot remove their own admin role'; end if;
  if p_tier not in ('free', 'plus') then raise exception 'Invalid plan'; end if;
  update public.users set app_role = p_role, subscription_tier = p_tier, disabled = p_disabled where id = p_user;
end $$;

-- ---------------------------------------------------------------------------
-- Subscriptions and payments
-- ---------------------------------------------------------------------------
create table public.plan_prices (
  plan text not null check (plan in ('plus')),
  billing_cycle text not null check (billing_cycle in ('monthly', 'yearly')),
  amount_centavos int not null check (amount_centavos > 0),
  currency text not null default 'PHP' check (currency = 'PHP'),
  primary key (plan, billing_cycle)
);
insert into public.plan_prices (plan, billing_cycle, amount_centavos) values ('plus', 'monthly', 19900), ('plus', 'yearly', 199900);
alter table public.plan_prices enable row level security;
create policy plan_prices_read on public.plan_prices for select using (true);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  plan text not null default 'plus' check (plan in ('plus')),
  billing_cycle text not null check (billing_cycle in ('monthly', 'yearly')),
  status text not null default 'active' check (status in ('active', 'cancelled', 'expired')),
  provider text not null default 'paymongo',
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  reminder_sent_for timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.subscriptions for each row execute function public.set_updated_at();

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  plan text not null default 'plus',
  billing_cycle text not null check (billing_cycle in ('monthly', 'yearly')),
  amount_centavos int not null check (amount_centavos > 0),
  currency text not null default 'PHP',
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'expired', 'refunded')),
  provider text not null default 'paymongo',
  provider_checkout_id text unique,
  provider_payment_id text,
  payment_method text,
  period_start timestamptz,
  period_end timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index payment_records_user_idx on public.payment_records(user_id, created_at desc);

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  payment_record_id uuid references public.payment_records(id) on delete set null,
  outcome text,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);

alter table public.subscriptions enable row level security;
alter table public.payment_records enable row level security;
alter table public.payment_events enable row level security;
create policy subscriptions_own on public.subscriptions for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy payment_records_own on public.payment_records for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy payment_events_admin on public.payment_events for select to authenticated using (public.is_admin());
-- No insert/update/delete policies: changes go only through the functions below.

-- Parent starts a checkout: the price comes from the database, not the browser.
create or replace function public.start_plus_checkout(p_cycle text)
returns table (payment_id uuid, amount_centavos int) language plpgsql security definer set search_path = public as $$
declare v_amount int; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Forbidden'; end if;
  select pp.amount_centavos into v_amount from public.plan_prices pp where pp.plan = 'plus' and pp.billing_cycle = p_cycle;
  if v_amount is null then raise exception 'INVALID_PLAN'; end if;
  if (select count(*) from public.payment_records r where r.user_id = auth.uid() and r.status = 'pending' and r.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'TOO_MANY_CHECKOUTS';
  end if;
  insert into public.payment_records (user_id, billing_cycle, amount_centavos) values (auth.uid(), p_cycle, v_amount) returning id into v_id;
  return query select v_id, v_amount;
end $$;

create or replace function public.set_checkout_reference(p_payment uuid, p_checkout text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.payment_records set provider_checkout_id = p_checkout
  where id = p_payment and user_id = auth.uid() and status = 'pending' and provider_checkout_id is null;
  if not found then raise exception 'Forbidden'; end if;
end $$;

-- Called only by the server webhook (service role) after the signature and the
-- payment were verified with PayMongo. Idempotent per event and per payment.
create or replace function public.confirm_plus_payment(p_event_id text, p_event_type text, p_checkout text,
  p_amount_centavos int, p_provider_payment text, p_method text)
returns text language plpgsql security definer set search_path = public as $$
declare
  r public.payment_records;
  s public.subscriptions;
  v_start timestamptz;
  v_end timestamptz;
begin
  if auth.uid() is not null then raise exception 'Forbidden'; end if;  -- server (service role) only
  insert into public.payment_events (provider, event_id, event_type) values ('paymongo', p_event_id, p_event_type)
  on conflict (provider, event_id) do nothing;
  if not found then return 'duplicate_event'; end if;

  select * into r from public.payment_records where provider_checkout_id = p_checkout for update;
  if not found then
    update public.payment_events set outcome = 'unknown_checkout' where provider = 'paymongo' and event_id = p_event_id;
    return 'unknown_checkout';
  end if;
  update public.payment_events set payment_record_id = r.id where provider = 'paymongo' and event_id = p_event_id;
  if r.status = 'paid' then
    update public.payment_events set outcome = 'already_paid' where provider = 'paymongo' and event_id = p_event_id;
    return 'already_paid';
  end if;
  if r.amount_centavos <> p_amount_centavos then
    update public.payment_records set status = 'failed' where id = r.id;
    update public.payment_events set outcome = 'amount_mismatch' where provider = 'paymongo' and event_id = p_event_id;
    return 'amount_mismatch';
  end if;

  select * into s from public.subscriptions where user_id = r.user_id for update;
  -- A renewal before the end extends from the current end; otherwise it starts now.
  v_start := case when found and s.status = 'active' and s.current_period_end > now() then s.current_period_end else now() end;
  v_end := v_start + case r.billing_cycle when 'yearly' then interval '1 year' else interval '1 month' end;

  update public.payment_records set status = 'paid', paid_at = now(), provider_payment_id = p_provider_payment,
    payment_method = left(p_method, 40), period_start = v_start, period_end = v_end where id = r.id;
  insert into public.subscriptions (user_id, billing_cycle, status, current_period_start, current_period_end)
  values (r.user_id, r.billing_cycle, 'active', v_start, v_end)
  on conflict (user_id) do update set billing_cycle = excluded.billing_cycle, status = 'active',
    current_period_start = case when public.subscriptions.status = 'active' and public.subscriptions.current_period_end > now() then public.subscriptions.current_period_start else excluded.current_period_start end,
    current_period_end = excluded.current_period_end, cancel_at_period_end = false, cancelled_at = null, reminder_sent_for = null;

  perform set_config('littlesteps.internal', 'on', true);
  update public.users set subscription_tier = 'plus' where id = r.user_id;
  perform set_config('littlesteps.internal', '', true);

  insert into public.notifications (user_id, kind, title, body, link)
  values (r.user_id, 'subscription', 'Welcome to LittleSteps Plus',
    'Payment received. Plus is active until ' || to_char(v_end at time zone 'Asia/Manila', 'Mon DD, YYYY') || '.', '/billing');
  update public.payment_events set outcome = 'activated' where provider = 'paymongo' and event_id = p_event_id;
  return 'activated';
end $$;

create or replace function public.mark_checkout_failed(p_event_id text, p_event_type text, p_checkout text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then raise exception 'Forbidden'; end if;  -- server (service role) only
  insert into public.payment_events (provider, event_id, event_type, outcome) values ('paymongo', p_event_id, p_event_type, 'failed')
  on conflict (provider, event_id) do nothing;
  if not found then return 'duplicate_event'; end if;
  update public.payment_records set status = 'failed' where provider_checkout_id = p_checkout and status = 'pending';
  return 'failed';
end $$;

-- Parent cancels: no more reminders, Plus stays until the paid period ends.
create or replace function public.cancel_my_subscription(p_cancel boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.subscriptions set cancel_at_period_end = p_cancel, cancelled_at = case when p_cancel then now() else null end
  where user_id = auth.uid() and status = 'active';
  if not found then raise exception 'NO_ACTIVE_SUBSCRIPTION'; end if;
end $$;

-- Daily job (server cron, service role): end expired periods, send renewal reminders.
-- Accounts given Plus by an admin without a subscription are not touched.
create or replace function public.process_subscriptions()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_expired int := 0; v_reminded int := 0; s record;
begin
  if auth.uid() is not null then raise exception 'Forbidden'; end if;  -- server (service role) only
  perform set_config('littlesteps.internal', 'on', true);
  for s in select * from public.subscriptions where status = 'active' and current_period_end <= now() for update loop
    update public.subscriptions set status = case when s.cancel_at_period_end then 'cancelled' else 'expired' end where id = s.id;
    update public.users set subscription_tier = 'free' where id = s.user_id;
    insert into public.notifications (user_id, kind, title, body, link)
    values (s.user_id, 'subscription', 'Your Plus plan has ended',
      'Your children''s records are safe and still yours. You can renew Plus any time.', '/pricing');
    v_expired := v_expired + 1;
  end loop;
  for s in select * from public.subscriptions where status = 'active' and not cancel_at_period_end
      and current_period_end between now() and now() + interval '3 days'
      and reminder_sent_for is distinct from current_period_end for update loop
    update public.subscriptions set reminder_sent_for = s.current_period_end where id = s.id;
    insert into public.notifications (user_id, kind, title, body, link)
    values (s.user_id, 'subscription', 'Plus renews soon',
      'Your Plus plan ends on ' || to_char(s.current_period_end at time zone 'Asia/Manila', 'Mon DD, YYYY') || '. Renew to keep Plus features.', '/billing');
    v_reminded := v_reminded + 1;
  end loop;
  update public.payment_records set status = 'expired' where status = 'pending' and created_at < now() - interval '2 days';
  perform set_config('littlesteps.internal', '', true);
  return jsonb_build_object('expired', v_expired, 'reminded', v_reminded);
end $$;

revoke execute on function public.start_plus_checkout(text), public.set_checkout_reference(uuid, text), public.cancel_my_subscription(boolean),
  public.confirm_plus_payment(text, text, text, int, text, text), public.mark_checkout_failed(text, text, text), public.process_subscriptions() from public, anon, authenticated;
grant execute on function public.start_plus_checkout(text), public.set_checkout_reference(uuid, text), public.cancel_my_subscription(boolean) to authenticated;
grant execute on function public.confirm_plus_payment(text, text, text, int, text, text), public.mark_checkout_failed(text, text, text), public.process_subscriptions() to service_role;

-- ---------------------------------------------------------------------------
-- Parent Circle: read free, participate with Plus
-- ---------------------------------------------------------------------------
create or replace function public.community_has_plus()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = auth.uid() and (u.subscription_tier = 'plus' or u.app_role in ('admin', 'reviewer')))
    or exists (select 1 from public.professional_profiles p where p.user_id = auth.uid() and p.status = 'verified')
    or exists (select 1 from public.specialists sp where sp.user_id = auth.uid() and sp.status = 'verified');
$$;
grant execute on function public.community_has_plus() to authenticated;

drop policy cgm_insert on public.community_group_members;
create policy cgm_insert on public.community_group_members for insert with check (
  (user_id = auth.uid() and public.community_can_participate() and public.community_has_plus()) or public.is_staff());

drop policy cp_insert on public.community_posts;
create policy cp_insert on public.community_posts for insert with check (
  author_id = auth.uid()
  and public.community_can_participate()
  and public.community_has_plus()
  and (group_id is null or public.community_is_group_member(group_id)));

drop policy cco_insert on public.community_comments;
create policy cco_insert on public.community_comments for insert with check (
  author_id = auth.uid()
  and public.community_can_participate()
  and public.community_has_plus()
  and exists (select 1 from public.community_posts p
              where p.id = post_id and p.status = 'published' and not public.community_blocked_between(p.author_id)));

drop policy cr_insert on public.community_reactions;
create policy cr_insert on public.community_reactions for insert with check (
  user_id = auth.uid() and public.community_can_participate() and public.community_has_plus()
  and ((post_id is not null and exists (select 1 from public.community_posts p where p.id = post_id and p.status = 'published'))
    or (comment_id is not null and exists (select 1 from public.community_comments c where c.id = comment_id and c.status = 'published'))));

-- Admin dashboard: plan counts and recurring revenue from real payments only.
create or replace function public.admin_billing_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  return jsonb_build_object(
    'plus_users', (select count(*) from public.users where subscription_tier = 'plus'),
    'paying_monthly', (select count(*) from public.subscriptions where status = 'active' and billing_cycle = 'monthly' and current_period_end > now()),
    'paying_yearly', (select count(*) from public.subscriptions where status = 'active' and billing_cycle = 'yearly' and current_period_end > now()),
    'mrr_centavos', (select coalesce(sum(case s.billing_cycle when 'monthly' then p.amount_centavos else round(p.amount_centavos / 12.0) end), 0)
       from public.subscriptions s join public.plan_prices p on p.plan = s.plan and p.billing_cycle = s.billing_cycle
       where s.status = 'active' and s.current_period_end > now() and not s.cancel_at_period_end),
    'revenue_30d_centavos', (select coalesce(sum(amount_centavos), 0) from public.payment_records where status = 'paid' and paid_at > now() - interval '30 days'),
    'cancelling', (select count(*) from public.subscriptions where status = 'active' and cancel_at_period_end)
  );
end $$;
revoke execute on function public.admin_billing_stats() from public, anon;
grant execute on function public.admin_billing_stats() to authenticated;
