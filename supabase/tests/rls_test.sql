-- RLS & permission tests. Run with scripts/test-db.sh. Any failure raises an exception.
\set ON_ERROR_STOP on
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
grant execute on all functions in schema public to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com', '{"display_name":"Parent A","language":"fil"}'),
 ('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com', '{}'),
 ('00000000-0000-0000-0000-00000000000c', 'carer.c@example.com', '{}'),
 ('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com', '{}');
update public.users set app_role = 'admin' where id = '00000000-0000-0000-0000-00000000000d';

create or replace function pg_temp.as_user(p uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
end $$;

create or replace function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'ASSERTION FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;

-- profile bootstrap
select pg_temp.assert((select language from public.parent_profiles where user_id = '00000000-0000-0000-0000-00000000000a') = 'fil', 'signup creates parent profile with language');

set role authenticated;

-- Parent A creates a child
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
insert into public.child_profiles (id, owner_id, name, birthday) values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-00000000000a', 'Amihan', '2023-01-15');
insert into public.feeding_observations (child_id, meal_type, foods_offered) values ('11111111-1111-1111-1111-111111111111', 'lunch', 'rice');
insert into public.developmental_milestones (id, child_id, title, category) values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Waves bye-bye', 'social');
update public.developmental_milestones set status = 'emerging' where id = '22222222-2222-2222-2222-222222222222';
select pg_temp.assert((select count(*) from public.milestone_observations where milestone_id = '22222222-2222-2222-2222-222222222222') = 2, 'milestone status history recorded');

-- free plan limit: second child rejected
do $$ begin
  insert into public.child_profiles (owner_id, name, birthday) values ('00000000-0000-0000-0000-00000000000a', 'Second', '2022-01-01');
  raise exception 'expected limit error';
exception when others then
  if sqlerrm not like 'CHILD_LIMIT_REACHED%' then raise; end if;
  raise notice 'ok - free plan limited to one child';
end $$;

-- demo child does not count toward limit
select public.create_demo_child() is not null as demo_created;

-- Cannot create a child for someone else
do $$ begin
  insert into public.child_profiles (owner_id, name, birthday) values ('00000000-0000-0000-0000-00000000000b', 'Spoof', '2022-01-01');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - cannot create child for another user';
end $$;

-- Cannot escalate own role
do $$ begin
  update public.users set app_role = 'admin' where id = '00000000-0000-0000-0000-00000000000a';
  if (select app_role from public.users where id = '00000000-0000-0000-0000-00000000000a') = 'admin' then raise exception 'escalated!'; end if;
  raise notice 'ok - cannot self-escalate (no update policy)';
exception when others then
  if sqlerrm = 'escalated!' then raise; end if;
  raise notice 'ok - cannot self-escalate (%)', sqlerrm;
end $$;

-- Parent B sees nothing of A's family
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.child_profiles) = 0, 'other family cannot see child');
select pg_temp.assert((select count(*) from public.feeding_observations) = 0, 'other family cannot see feeding records');
select pg_temp.assert((select count(*) from public.milestone_observations) = 0, 'other family cannot see milestone history');
update public.child_profiles set name = 'hacked' where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  insert into public.feeding_observations (child_id, meal_type) values ('11111111-1111-1111-1111-111111111111', 'snack');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - other family cannot insert records';
end $$;
select pg_temp.assert((select count(*) from storage.objects) = 0, 'storage empty baseline');
do $$ begin
  insert into storage.objects (bucket_id, name) values ('child-media', '11111111-1111-1111-1111-111111111111/photos/x.jpg');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - other family cannot upload to child folder';
end $$;

-- Parent A invites caregiver C (view only, feeding area only)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select name from public.child_profiles where id = '11111111-1111-1111-1111-111111111111') = 'Amihan', 'update by other family had no effect');
insert into public.caregiver_permissions (id, child_id, invited_by, invited_email, role, permission_level, areas, invite_token)
values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-00000000000a', 'carer.c@example.com', 'caregiver', 'view', array['profile','feeding'], '44444444-4444-4444-4444-444444444444');
insert into storage.objects (bucket_id, name) values ('child-media', '11111111-1111-1111-1111-111111111111/photos/a.jpg');

-- Wrong person cannot accept
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
do $$ begin
  perform public.accept_invitation('44444444-4444-4444-4444-444444444444');
  raise exception 'expected email mismatch';
exception when others then
  if sqlerrm not like '%different email%' then raise; end if;
  raise notice 'ok - invitation bound to invited email';
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'carer.c@example.com');
select pg_temp.assert((select count(*) from public.child_profiles) = 0, 'pending invite grants nothing');
select public.accept_invitation('44444444-4444-4444-4444-444444444444');
select pg_temp.assert((select count(*) from public.child_profiles) = 1, 'caregiver sees child after accepting');
select pg_temp.assert((select count(*) from public.feeding_observations) = 1, 'caregiver sees feeding (allowed area)');
select pg_temp.assert((select count(*) from public.developmental_milestones) = 0, 'caregiver cannot see milestones (area not granted)');
select pg_temp.assert((select count(*) from storage.objects) = 0, 'caregiver cannot see media (area not granted)');
do $$ begin
  insert into public.feeding_observations (child_id, meal_type) values ('11111111-1111-1111-1111-111111111111', 'snack');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - view-only caregiver cannot write';
end $$;
-- caregiver cannot upgrade own permission
do $$ begin
  update public.caregiver_permissions set permission_level = 'edit' where id = '33333333-3333-3333-3333-333333333333';
exception when insufficient_privilege then null;
end $$;
select pg_temp.assert((select permission_level from public.caregiver_permissions where id = '33333333-3333-3333-3333-333333333333') = 'view', 'caregiver cannot upgrade own permission');

-- Owner revokes
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
update public.caregiver_permissions set status = 'revoked' where id = '33333333-3333-3333-3333-333333333333';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'carer.c@example.com');
select pg_temp.assert((select count(*) from public.child_profiles) = 0, 'revoked caregiver loses access');

-- Admin: no child data without a grant; audit log visible; stats work
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select pg_temp.assert((select count(*) from public.child_profiles) = 0, 'admin cannot read child data without authorisation');
select pg_temp.assert((select count(*) from public.audit_logs where table_name = 'caregiver_permissions') >= 2, 'permission changes audited');
select pg_temp.assert((public.admin_stats() ->> 'users')::int = 4, 'admin stats');
select public.admin_set_user('00000000-0000-0000-0000-00000000000a', 'parent', 'premium', false);

-- Non-admin cannot use admin RPCs or read audit logs
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.audit_logs) = 0, 'parents cannot read audit logs');
do $$ begin perform public.admin_stats(); raise exception 'expected forbidden';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - admin_stats forbidden for parents'; end $$;
-- premium now allows a second child
insert into public.child_profiles (owner_id, name, birthday) values ('00000000-0000-0000-0000-00000000000a', 'Second', '2022-01-01');
select pg_temp.assert((select count(*) from public.child_profiles where not is_demo) = 2, 'premium allows additional children');
-- seed content visible
select pg_temp.assert((select count(*) from public.activity_library) >= 20, 'activity library visible');
select pg_temp.assert((select count(*) from public.educational_content where content_type = 'calm_guide') = 11, 'eleven CalmSteps guides');
select pg_temp.assert((select count(*) from public.aac_tiles) >= 30, 'default AAC board');
-- parent cannot self-approve an activity
insert into public.activity_library (id, owner_id, library, category, title) values ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-00000000000a', 'learning', 'custom', 'My activity');
update public.activity_library set review_status = 'approved', reviewed_by_name = 'Me' where id = '55555555-5555-5555-5555-555555555555';
select pg_temp.assert((select review_status from public.activity_library where id = '55555555-5555-5555-5555-555555555555') = 'unreviewed', 'parent cannot self-approve activity');
-- AI allowance consumes
select pg_temp.assert(public.consume_ai_message() >= 0, 'AI allowance consumed');
select pg_temp.assert((select ai_messages_used from public.users where id = '00000000-0000-0000-0000-00000000000a') = 1, 'AI usage counted');
do $$ begin
  update public.users set subscription_tier = 'family' where id = '00000000-0000-0000-0000-00000000000a';
  raise notice 'ok - tier unchanged (no update policy)';
exception when others then raise notice 'ok - parent cannot change own plan (%)', sqlerrm;
end $$;
select pg_temp.assert((select subscription_tier from public.users where id = '00000000-0000-0000-0000-00000000000a') = 'premium', 'plan not self-upgradable');

reset role;
\echo ALL RLS TESTS PASSED
