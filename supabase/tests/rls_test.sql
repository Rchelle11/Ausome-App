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

-- Account types: sign-up picks parent or professional, never a staff role
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'pro.signup@example.com', '{"account_type":"professional","display_name":"Dr Signup","phone":"0917 000 0000"}'),
 ('00000000-0000-0000-0000-0000000000a2', 'sneaky@example.com', '{"account_type":"admin","app_role":"admin"}');
select pg_temp.assert((select app_role from public.users where id = '00000000-0000-0000-0000-0000000000a1') = 'professional', 'professional sign-up gets the professional role');
select pg_temp.assert((select phone from public.parent_profiles where user_id = '00000000-0000-0000-0000-0000000000a1') = '0917 000 0000', 'sign-up stores the contact number');
select pg_temp.assert((select app_role from public.users where id = '00000000-0000-0000-0000-0000000000a2') = 'parent', 'sign-up cannot choose admin');
select pg_temp.assert((select app_role from public.users where id = '00000000-0000-0000-0000-00000000000a') = 'parent', 'default sign-up is a parent account');
select pg_temp.assert(not (select onboarding_completed from public.parent_profiles where user_id = '00000000-0000-0000-0000-00000000000a'), 'new parents start onboarding');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1', 'pro.signup@example.com');
do $$ begin
  insert into public.child_profiles (owner_id, name, birthday) values ('00000000-0000-0000-0000-0000000000a1', 'Not mine', '2022-01-01');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - professional accounts cannot create child profiles'; end $$;
do $$ begin
  update public.users set app_role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
exception when others then if sqlerrm not like 'Not allowed%' then raise; end if; end $$;
select pg_temp.assert(public.current_app_role() = 'professional', 'users cannot change their own role');
select pg_temp.assert(public.current_app_role() = 'professional', 'current_app_role reports the signed-in role');
reset role;
select set_config('request.jwt.claim.sub', '', false);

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

-- free plan limit: a second child is rejected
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
select pg_temp.assert((public.admin_stats() ->> 'users')::int = 6, 'admin stats');
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-00000000000a', 'parent', 'premium', false); raise exception 'expected error';
exception when others then if sqlerrm <> 'Invalid plan' then raise; end if; raise notice 'ok - old plan names rejected'; end $$;
select public.admin_set_user('00000000-0000-0000-0000-00000000000a', 'parent', 'plus', false);

-- Non-admin cannot use admin RPCs or read audit logs
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.audit_logs) = 0, 'parents cannot read audit logs');
do $$ begin perform public.admin_stats(); raise exception 'expected forbidden';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - admin_stats forbidden for parents'; end $$;
-- users cannot give themselves Plus
do $$ begin update public.users set subscription_tier = 'free' where id = '00000000-0000-0000-0000-00000000000a';
exception when others then if sqlerrm not like 'Not allowed%' then raise; end if; end $$;
select pg_temp.assert((select subscription_tier from public.users where id = '00000000-0000-0000-0000-00000000000a') = 'plus', 'plan cannot be changed by the user');
do $$ begin perform public.start_plus_checkout('weekly'); raise exception 'expected error';
exception when others then if sqlerrm <> 'INVALID_PLAN' then raise; end if; raise notice 'ok - only real plans can be bought'; end $$;
select pg_temp.assert((select amount_centavos from public.start_plus_checkout('yearly')) = 199900, 'price comes from the database');
do $$ begin
  insert into public.payment_records (user_id, billing_cycle, amount_centavos, status) values ('00000000-0000-0000-0000-00000000000a', 'monthly', 1, 'paid');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - payments cannot be written from the browser';
end $$;
do $$ begin perform public.confirm_plus_payment('evt_x', 'checkout_session.payment.paid', 'cs_x', 19900, 'pay_x', 'gcash'); raise exception 'expected error';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - only the server webhook can confirm payments'; end $$;
-- plus allows more children
insert into public.child_profiles (owner_id, name, birthday) values ('00000000-0000-0000-0000-00000000000a', 'Second', '2022-01-01');
select pg_temp.assert((select count(*) from public.child_profiles where not is_demo) = 2, 'plus allows additional children');
-- seed content visible
select pg_temp.assert((select count(*) from public.activity_library) >= 20, 'activity library visible');
select pg_temp.assert((select count(*) from public.educational_content where content_type = 'calm_guide') = 12, 'twelve CalmSteps guides');
select pg_temp.assert((select count(*) from public.aac_tiles) >= 30, 'default AAC board');
-- parent cannot self-approve an activity
insert into public.activity_library (id, owner_id, library, category, title) values ('55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-00000000000a', 'learning', 'custom', 'My activity');
update public.activity_library set review_status = 'approved', reviewed_by_name = 'Me' where id = '55555555-5555-5555-5555-555555555555';
select pg_temp.assert((select review_status from public.activity_library where id = '55555555-5555-5555-5555-555555555555') = 'unreviewed', 'parent cannot self-approve activity');
-- AI allowance consumes
select pg_temp.assert(public.reserve_ai_credit('a1000000-0000-0000-0000-000000000001') = 299, 'plus: 300 credits, one reserved');
select pg_temp.assert(public.settle_ai_credit('a1000000-0000-0000-0000-000000000001', true) = 299, 'AI credit charged');
select pg_temp.assert((select ai_messages_used from public.users where id = '00000000-0000-0000-0000-00000000000a') = 1, 'AI usage counted');
do $$ begin
  update public.users set subscription_tier = 'free' where id = '00000000-0000-0000-0000-00000000000a';
  raise notice 'ok - tier unchanged (no update policy)';
exception when others then raise notice 'ok - parent cannot change own plan (%)', sqlerrm;
end $$;
select pg_temp.assert((select subscription_tier from public.users where id = '00000000-0000-0000-0000-00000000000a') = 'plus', 'plan not self-changeable');

-- ===========================================================================
-- Parent Circle (community)
-- ===========================================================================
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000e', 'pro.e@example.com', '{}'),
 ('00000000-0000-0000-0000-00000000000f', 'parent.f@example.com', '{}');
set role authenticated;

-- Opt-in: nothing visible before joining
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.community_groups) = 0, 'groups hidden before joining Parent Circle');
select pg_temp.assert((select count(*) from public.community_categories) = 8, 'eight community categories');
do $$ begin
  insert into public.community_posts (author_id, body) values ('00000000-0000-0000-0000-00000000000a', 'hello');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - cannot post before joining';
end $$;
-- Professional titles cannot be used in a display name
do $$ begin
  insert into public.community_members (user_id, display_name, accepted_guidelines_at) values ('00000000-0000-0000-0000-00000000000a', 'Dr. Amihan', now());
  raise exception 'expected title error';
exception when others then if sqlerrm <> 'PROFESSIONAL_TITLE_NOT_ALLOWED' then raise; end if; raise notice 'ok - professional title blocked in display name';
end $$;
-- Guidelines must be accepted; status cannot be self-set
do $$ begin
  insert into public.community_members (user_id, display_name) values ('00000000-0000-0000-0000-00000000000a', 'Mama A');
  raise exception 'expected error';
exception when not_null_violation or insufficient_privilege then raise notice 'ok - must accept guidelines to join';
end $$;
insert into public.community_members (user_id, display_name, accepted_guidelines_at, status, suspended_until) values ('00000000-0000-0000-0000-00000000000a', 'Mama A', now(), 'suspended', now() + interval '9 days');
select pg_temp.assert((select status from public.community_members where user_id = '00000000-0000-0000-0000-00000000000a') = 'active', 'join forces active status');
select pg_temp.assert((select count(*) from public.community_groups) = 5, 'five starter groups visible after joining');
-- Cannot join on someone else's behalf
do $$ begin
  insert into public.community_members (user_id, display_name, accepted_guidelines_at) values ('00000000-0000-0000-0000-00000000000b', 'Spoof', now());
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - cannot enrol another user';
end $$;

-- Post: author forced, status forced
insert into public.community_posts (id, author_id, category_id, body, status, is_seed)
  select '66666666-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', id, 'My son said mama today!', 'removed', true from public.community_categories where slug = 'achievements';
select pg_temp.assert((select status from public.community_posts where id = '66666666-0000-0000-0000-000000000001') = 'published' and not (select is_seed from public.community_posts where id = '66666666-0000-0000-0000-000000000001'), 'author cannot choose status or seed flag');
-- Screening sends risky posts to review and opens an urgent auto-report
insert into public.community_posts (id, author_id, body) values ('66666666-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'Has anyone tried MMS to cure autism?');
select pg_temp.assert((select status from public.community_posts where id = '66666666-0000-0000-0000-000000000002') = 'pending_review', 'dangerous treatment post held for review');
insert into public.community_posts (id, author_id, body) values ('66666666-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'Text me at 0917 123 4567');
select pg_temp.assert((select moderation_note from public.community_posts where id = '66666666-0000-0000-0000-000000000003') = 'personal_info', 'phone number held for review');
-- Duplicate detection
do $$ begin
  insert into public.community_posts (author_id, body) values ('00000000-0000-0000-0000-00000000000a', 'My son said MAMA today!');
  raise exception 'expected duplicate';
exception when others then if sqlerrm <> 'COMMUNITY_DUPLICATE' then raise; end if; raise notice 'ok - duplicate post blocked';
end $$;
-- Only verified professionals can publish professional articles
do $$ begin
  insert into public.community_posts (author_id, post_type, body) values ('00000000-0000-0000-0000-00000000000a', 'professional', 'Tips');
  raise exception 'expected error';
exception when others then if sqlerrm <> 'PROFESSIONAL_ONLY' then raise; end if; raise notice 'ok - unverified user cannot publish as professional';
end $$;
-- Image needs own folder + consent
do $$ begin
  insert into public.community_posts (author_id, body, image_path, image_consent) values ('00000000-0000-0000-0000-00000000000a', 'photo', '00000000-0000-0000-0000-00000000000b/x.jpg', true);
  raise exception 'expected error';
exception when others then if sqlerrm <> 'INVALID_IMAGE' then raise; end if; raise notice 'ok - image must be in own folder';
end $$;
insert into storage.objects (bucket_id, name) values ('community-media', '00000000-0000-0000-0000-00000000000a/pic.jpg');
insert into public.community_posts (id, author_id, body, image_path, image_consent) values ('66666666-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000a', 'Our sensory bin', '00000000-0000-0000-0000-00000000000a/pic.jpg', true);
-- Group post
insert into public.community_group_members (group_id, user_id, role) select id, '00000000-0000-0000-0000-00000000000a', 'moderator' from public.community_groups where slug = 'autism-parents';
select pg_temp.assert((select role from public.community_group_members where user_id = '00000000-0000-0000-0000-00000000000a') = 'member', 'cannot make yourself a group moderator');
insert into public.community_posts (id, author_id, group_id, body) select '66666666-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000a', id, 'Group only post' from public.community_groups where slug = 'autism-parents';
do $$ begin
  insert into public.community_posts (author_id, group_id, body) select '00000000-0000-0000-0000-00000000000a', id, 'not a member' from public.community_groups where slug = 'feeding-support';
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - cannot post in a group you have not joined';
end $$;

-- Parent B: not a member sees nothing
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.community_posts) = 0, 'non-members cannot read community posts');
select pg_temp.assert((select count(*) from storage.objects where bucket_id = 'community-media') = 0, 'non-members cannot see community images');
-- Free parents who join still cannot read, post, react or join groups
insert into public.community_members (user_id, display_name, accepted_guidelines_at) values ('00000000-0000-0000-0000-00000000000b', 'Papa B', now());
select pg_temp.assert((select count(*) from public.community_posts) = 0, 'free parents cannot read Parent Circle posts');
do $$ begin
  insert into public.community_reactions (user_id, post_id, kind) values ('00000000-0000-0000-0000-00000000000b', '66666666-0000-0000-0000-000000000001', 'love');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - free parents cannot react';
end $$;
do $$ begin
  insert into public.community_posts (author_id, body) values ('00000000-0000-0000-0000-00000000000b', 'free post');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - free parents cannot post';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select public.admin_set_user('00000000-0000-0000-0000-00000000000b', 'parent', 'plus', false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.community_posts) = 2, 'member sees published public posts only (not held, not group)');
select pg_temp.assert((select count(*) from storage.objects where bucket_id = 'community-media') = 1, 'member sees image of a visible post');
select pg_temp.assert(not exists (select 1 from public.community_posts where id = '66666666-0000-0000-0000-000000000005'), 'group post hidden from non-group members');
-- Others cannot edit or delete A's post
update public.community_posts set body = 'hacked' where id = '66666666-0000-0000-0000-000000000001';
delete from public.community_posts where id = '66666666-0000-0000-0000-000000000001';
select pg_temp.assert((select body from public.community_posts where id = '66666666-0000-0000-0000-000000000001') = 'My son said mama today!', 'cannot edit or delete another parent''s post');
-- Comment, react, save
insert into public.community_comments (id, post_id, author_id, body) values ('77777777-0000-0000-0000-000000000001', '66666666-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'So happy for you!');
insert into public.community_reactions (user_id, post_id, kind) values ('00000000-0000-0000-0000-00000000000b', '66666666-0000-0000-0000-000000000001', 'love');
insert into public.community_saved_posts (user_id, post_id) values ('00000000-0000-0000-0000-00000000000b', '66666666-0000-0000-0000-000000000001');
do $$ begin
  insert into public.community_comments (post_id, author_id, body) values ('66666666-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', 'reply to held post');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - cannot comment on a post under review';
end $$;
-- Diagnosing in a comment is held
insert into public.community_comments (id, post_id, author_id, body) values ('77777777-0000-0000-0000-000000000002', '66666666-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'Your son definitely has autism.');
select pg_temp.assert((select status from public.community_comments where id = '77777777-0000-0000-0000-000000000002') = 'pending_review', 'diagnosing comment held for review');
-- Report: reporter cannot set triage fields
insert into public.community_reports (reporter_id, post_id, reason, status, priority) values ('00000000-0000-0000-0000-00000000000b', '66666666-0000-0000-0000-000000000001', 'spam', 'dismissed', 'urgent');
select pg_temp.assert((select status = 'open' and priority = 'normal' and reported_user_id = '00000000-0000-0000-0000-00000000000a' from public.community_reports where reporter_id = '00000000-0000-0000-0000-00000000000b'), 'report triage fields set by the system');
select pg_temp.assert((select count(*) from public.community_reports) = 1, 'reporters see only their own reports');
select pg_temp.assert((select count(*) from public.community_moderation_actions) = 0, 'members cannot read the moderation log');
do $$ begin perform public.community_moderate('post', '66666666-0000-0000-0000-000000000001', 'remove', 'x'); raise exception 'expected forbidden';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - members cannot moderate'; end $$;

-- Group chat: everyone who joins a group is in its chat
select pg_temp.assert((select count(*) from public.community_group_messages) = 0, 'group chat hidden from non-members of the group');
do $$ begin
  insert into public.community_group_messages (group_id, author_id, body) select id, '00000000-0000-0000-0000-00000000000b', 'hi' from public.community_groups where slug = 'autism-parents';
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - cannot chat in a group you have not joined'; end $$;
insert into public.community_group_members (group_id, user_id) select id, '00000000-0000-0000-0000-00000000000b' from public.community_groups where slug = 'autism-parents';
select pg_temp.assert((select count(*) from public.community_group_messages where kind = 'joined') = 2, 'joining adds you to the chat with a joined notice');
insert into public.community_group_messages (id, group_id, author_id, kind, status, body)
  select '88888888-0000-0000-0000-000000000001', id, '00000000-0000-0000-0000-00000000000a', 'joined', 'removed', ' Hello everyone! ' from public.community_groups where slug = 'autism-parents';
select pg_temp.assert((select author_id = '00000000-0000-0000-0000-00000000000b' and kind = 'text' and status = 'published' and body = 'Hello everyone!'
  from public.community_group_messages where id = '88888888-0000-0000-0000-000000000001'), 'chat author, kind and status forced');
do $$ begin
  insert into public.community_group_messages (group_id, author_id, body) select id, '00000000-0000-0000-0000-00000000000b', 'Call me 0917 123 4567' from public.community_groups where slug = 'autism-parents';
  raise exception 'expected screen';
exception when others then if sqlerrm <> 'CHAT_SCREENED:personal_info' then raise; end if; raise notice 'ok - risky chat message not sent'; end $$;
-- Parent A sees B's message and an unread count; reading clears it
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert(exists (select 1 from public.community_group_messages where id = '88888888-0000-0000-0000-000000000001'), 'group members read the chat');
select pg_temp.assert((select sum(unread) from public.community_group_chat_unread()) = 1, 'unread chat count');
select public.community_mark_group_read((select id from public.community_groups where slug = 'autism-parents'));
select pg_temp.assert((select sum(unread) from public.community_group_chat_unread()) = 0, 'reading the chat clears unread');
update public.community_group_messages set body = 'edited' where id = '88888888-0000-0000-0000-000000000001';
select pg_temp.assert((select body from public.community_group_messages where id = '88888888-0000-0000-0000-000000000001') = 'Hello everyone!', 'cannot edit another member''s chat message');
do $$ begin perform public.community_delete_group_message('88888888-0000-0000-0000-000000000001'); raise exception 'expected forbidden';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - cannot delete another member''s chat message'; end $$;
do $$ begin perform public.community_remove_group_message('88888888-0000-0000-0000-000000000001', 'x'); raise exception 'expected forbidden';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - members cannot remove chat messages'; end $$;
-- B deletes own message, then leaves and loses access
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select public.community_delete_group_message('88888888-0000-0000-0000-000000000001');
select pg_temp.assert((select deleted_at is not null and body = 'Message deleted' from public.community_group_messages where id = '88888888-0000-0000-0000-000000000001'), 'author deletes own chat message');
delete from public.community_group_members where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.assert((select count(*) from public.community_group_messages) = 0, 'leaving the group removes chat access');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select pg_temp.assert((select count(*) from public.community_group_messages where kind = 'left') = 1, 'leaving posts a left notice');
select public.community_remove_group_message((select id from public.community_group_messages where kind = 'joined' limit 1), 'test');
select pg_temp.assert((select count(*) from public.community_moderation_actions where action = 'remove_group_message') = 1, 'staff remove chat messages with a log entry');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
-- Messaging tables are all protected by RLS, and private child data stays private
select pg_temp.assert(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname ~ 'message|conversation' and not c.relrowsecurity), 'messaging tables have RLS');
select pg_temp.assert((select count(*) from public.child_profiles) = 0, 'community membership grants no child data');

-- Blocking hides content both ways and stops replies
insert into public.community_blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
select pg_temp.assert(not exists (select 1 from public.community_posts where author_id = '00000000-0000-0000-0000-00000000000a'), 'blocked user''s posts hidden');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert(not exists (select 1 from public.community_comments where author_id = '00000000-0000-0000-0000-00000000000b'), 'blocker''s comments hidden from blocked user');
select pg_temp.assert((select count(*) from public.community_blocks) = 0, 'blocked user cannot see who blocked them');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
delete from public.community_blocks;

-- Three separate reports hide a post until reviewed
reset role;
insert into public.community_members (user_id, display_name, accepted_guidelines_at) values
  ('00000000-0000-0000-0000-00000000000c', 'Ate C', now()), ('00000000-0000-0000-0000-00000000000f', 'Tita F', now());
select set_config('littlesteps.internal', 'on', false);
update public.users set subscription_tier = 'plus' where id in ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000f');
select set_config('littlesteps.internal', '', false);
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c', 'carer.c@example.com');
insert into public.community_reports (reporter_id, post_id, reason) values ('00000000-0000-0000-0000-00000000000c', '66666666-0000-0000-0000-000000000001', 'harassment');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f', 'parent.f@example.com');
insert into public.community_reports (reporter_id, post_id, reason) values ('00000000-0000-0000-0000-00000000000f', '66666666-0000-0000-0000-000000000001', 'child_safety');
select pg_temp.assert((select priority from public.community_reports where reporter_id = '00000000-0000-0000-0000-00000000000f') = 'urgent', 'child safety reports are urgent');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select status from public.community_posts where id = '66666666-0000-0000-0000-000000000001') = 'pending_review', 'three reports hide the post for review');
-- The author cannot republish it
update public.community_posts set status = 'published', body = 'My son said mama today!!' where id = '66666666-0000-0000-0000-000000000001';
select pg_temp.assert((select status from public.community_posts where id = '66666666-0000-0000-0000-000000000001') = 'pending_review', 'author cannot republish held post');

-- Professional verification: only an administrator can verify
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e', 'pro.e@example.com');
do $$ begin
  insert into public.community_members (user_id, display_name, accepted_guidelines_at) values ('00000000-0000-0000-0000-00000000000e', 'Teacher Liza', now());
  raise exception 'expected title error';
exception when others then if sqlerrm <> 'PROFESSIONAL_TITLE_NOT_ALLOWED' then raise; end if; raise notice 'ok - "Teacher" title blocked in display name';
end $$;
insert into public.community_members (user_id, display_name, accepted_guidelines_at) values ('00000000-0000-0000-0000-00000000000e', 'Liza', now());
insert into public.professional_profiles (id, user_id, profession, status, verified_at) values ('88888888-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000e', 'speech_language_pathologist', 'verified', now());
select pg_temp.assert((select status from public.professional_profiles where id = '88888888-0000-0000-0000-000000000001') = 'pending', 'cannot self-verify on create');
update public.professional_profiles set status = 'verified' where id = '88888888-0000-0000-0000-000000000001';
select pg_temp.assert((select status from public.professional_profiles where id = '88888888-0000-0000-0000-000000000001') = 'pending', 'cannot self-verify on update');
insert into public.professional_verifications (id, professional_id, user_id, profession, full_name, license_type, license_number, issuing_body, status)
  values ('99999999-0000-0000-0000-000000000001', '88888888-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000e', 'x', 'Liza Santos', 'Speech-Language Pathologist', '0001234', 'PRC', 'approved');
select pg_temp.assert((select status from public.professional_verifications where id = '99999999-0000-0000-0000-000000000001') = 'pending', 'verification request starts pending');
do $$ begin perform public.community_review_professional('99999999-0000-0000-0000-000000000001', true, 'x'); raise exception 'expected forbidden';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - applicant cannot approve own verification'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.professional_profiles) = 0, 'unverified professional profiles are hidden');
select pg_temp.assert((select count(*) from public.professional_verifications) = 0, 'credential details are private');

-- Admin: review queue, moderation, verification, suspension
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select pg_temp.assert((select count(*) from public.professional_verifications) = 1, 'admin sees verification requests');
select pg_temp.assert((select count(*) from public.community_reports where reporter_id is null) >= 3, 'screened content appears in the admin review queue');
select public.community_review_professional('99999999-0000-0000-0000-000000000001', true, 'PRC licence checked');
select pg_temp.assert((select status from public.professional_profiles where id = '88888888-0000-0000-0000-000000000001') = 'verified', 'admin verifies professional');
select public.community_moderate('post', '66666666-0000-0000-0000-000000000001', 'restore', 'Reports reviewed — no breach');
select pg_temp.assert((select status from public.community_posts where id = '66666666-0000-0000-0000-000000000001') = 'published', 'moderator restores post');
select pg_temp.assert((select count(*) from public.community_reports where post_id = '66666666-0000-0000-0000-000000000001' and comment_id is null and status = 'open') = 0, 'restoring resolves the reports');
select public.community_moderate('post', '66666666-0000-0000-0000-000000000002', 'remove', 'Dangerous treatment');
select public.community_moderate('comment', '77777777-0000-0000-0000-000000000002', 'remove', 'Diagnosis');
select public.community_suspend('00000000-0000-0000-0000-00000000000b', 7, 'Repeated diagnosis comments');
select pg_temp.assert((select count(*) from public.community_moderation_actions where action <> 'remove_group_message') = 5, 'every moderation decision is logged');

-- Verified professional can now publish; removed and suspended content rules hold
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e', 'pro.e@example.com');
insert into public.community_posts (author_id, post_type, title, body) values ('00000000-0000-0000-0000-00000000000e', 'professional', 'Building words through play', 'Follow your child''s lead and name what they look at.');
select pg_temp.assert((select count(*) from public.professional_profiles where status = 'verified') = 1, 'verified badge visible to members');
update public.professional_profiles set profession = 'occupational_therapist' where id = '88888888-0000-0000-0000-000000000001';
select pg_temp.assert((select status from public.professional_profiles where id = '88888888-0000-0000-0000-000000000001') = 'pending', 'changing profession needs re-verification');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
do $$ begin
  insert into public.community_posts (author_id, body) values ('00000000-0000-0000-0000-00000000000b', 'I am back');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - suspended member cannot post';
end $$;
update public.community_members set status = 'active', suspended_until = null where user_id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.assert((select status from public.community_members where user_id = '00000000-0000-0000-0000-00000000000b') = 'suspended', 'cannot lift own suspension');
select pg_temp.assert(not exists (select 1 from public.community_posts where id = '66666666-0000-0000-0000-000000000002'), 'removed post hidden from members');
-- Leaving Parent Circle deletes the member's posts and comments
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
delete from public.community_members where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.assert((select count(*) from public.community_posts where author_id = '00000000-0000-0000-0000-00000000000a') = 0, 'leaving removes your posts');
select pg_temp.assert((select count(*) from public.community_posts) = 0, 'after leaving, community is hidden again');


-- ===========================================================================
-- Understanding My Child's Development
-- ===========================================================================
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.developmental_guide_questions) = 18, 'parents can read observation questions');
select pg_temp.assert((select count(*) from public.developmental_guide_content where section = 'age_guide') = 8, 'eight age guides published');
select pg_temp.assert((select count(*) from public.developmental_guide_content where review_status = 'unreviewed') = 31, 'content starts as awaiting professional review');
insert into public.parent_observation_sessions (id, child_id, child_age_months) values ('99999999-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 40);
insert into public.parent_observation_answers (session_id, child_id, question_id, answer, notes)
  select '99999999-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', id, 'sometimes', 'Looks when called at home, not at the park' from public.developmental_guide_questions where key = 'responds_name';
do $$ begin
  insert into public.observation_summaries (session_id, child_id, summary) values ('99999999-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '{"developing":[],"risk_score":42}');
  raise exception 'expected summary guard';
exception when others then
  if sqlerrm not like 'SUMMARY_FIELD_NOT_ALLOWED%' then raise; end if;
  raise notice 'ok - summaries cannot carry scores or extra fields';
end $$;
insert into public.observation_summaries (session_id, child_id, summary) values ('99999999-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '{"developing":[],"observe":[{"key":"responds_name"}],"regression":false}');
do $$ begin
  insert into public.developmental_guide_content (slug, section, title_en, title_fil) values ('fake', 'lesson', 'Fake', 'Fake');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - parents cannot write guide content';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.parent_observation_sessions) = 0 and (select count(*) from public.parent_observation_answers) = 0
  and (select count(*) from public.observation_summaries) = 0, 'other families cannot see observation guide answers');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
insert into public.content_review_records (content_id, reviewer_name, reviewer_credentials, decision, comments)
  select id, 'Sample Reviewer', 'Developmental Pediatrician (test)', 'approved', 'Accurate' from public.developmental_guide_content where slug = 'what-is-autism';
select pg_temp.assert((select review_status = 'approved' and reviewer_name = 'Sample Reviewer' from public.developmental_guide_content where slug = 'what-is-autism'), 'approved review shows reviewer on content');
update public.developmental_guide_content set summary_en = 'Edited summary' where slug = 'what-is-autism';
select pg_temp.assert((select review_status = 'in_review' and version = 2 from public.developmental_guide_content where slug = 'what-is-autism'), 'editing approved content sends it back for review');

-- ===========================================================================
-- Find a Specialist
-- ===========================================================================
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-000000000009', 'pro.g@example.com', '{"account_type":"professional","display_name":"Pro G"}');
select pg_temp.assert((select app_role from public.users where id = '00000000-0000-0000-0000-000000000009') = 'professional', 'professional sign-up creates a professional account');
set role authenticated;

-- A professional creates a listing: always starts as draft, not public
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
insert into public.specialists (id, user_id, category_id, full_name, status, focus_areas, languages, offers_online)
  select 'aaaaaaaa-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000009', id, 'Maria Santos', 'verified', array['autism_support', 'speech_delay'], array['en', 'fil'], true
  from public.specialist_categories where slug = 'developmental-pediatrician';
select pg_temp.assert((select status from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'draft', 'new listing starts as draft');
insert into public.specialist_credentials (id, specialist_id, credential_type, title, issuing_body, credential_number, is_primary, status, expires_on)
  values ('aaaaaaaa-0000-0000-0000-0000000000c1', 'aaaaaaaa-0000-0000-0000-000000000001', 'prc_license', 'Physician licence', 'PRC', '0123456', true, 'verified', current_date + 400);
insert into public.specialist_credentials (specialist_id, credential_type, title, issuing_body)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'autism_training', 'Autism assessment course', 'Training institute');
select pg_temp.assert((select status from public.specialist_credentials where id = 'aaaaaaaa-0000-0000-0000-0000000000c1') = 'pending', 'professional cannot self-verify a credential');
insert into public.specialist_services (specialist_id, service) values ('aaaaaaaa-0000-0000-0000-000000000001', 'autism_assessment');
insert into public.specialist_clinics (id, specialist_id, name, verified_at) values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Sample Clinic', now());
select pg_temp.assert((select verified_at is null from public.specialist_clinics where id = 'aaaaaaaa-0000-0000-0000-0000000000a1'), 'professional cannot self-verify a clinic');
insert into public.clinic_locations (clinic_id, specialist_id, address_line, city, region, latitude, longitude)
  values ('aaaaaaaa-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000001', '123 Sample St', 'Quezon City', 'NCR', 14.65, 121.05);
insert into public.specialist_availability (specialist_id, weekday, start_time, end_time, source, verified_at)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 2, '13:00', '17:00', 'booking_provider', now());
select pg_temp.assert((select source = 'clinic_schedule' and verified_at is null from public.specialist_availability where specialist_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'professionals cannot mark hours as live booking slots or as verified');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.specialists) = 0, 'unverified listing is not visible to parents');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
select public.specialist_submit('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin
  perform public.specialist_review_listing('aaaaaaaa-0000-0000-0000-000000000001', 'verified', 'I am great');
  raise exception 'expected forbidden';
exception when others then
  if sqlerrm <> 'Forbidden' then raise; end if;
  raise notice 'ok - professionals cannot verify their own listing';
end $$;

-- Admin verification workflow
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
do $$ begin
  perform public.specialist_review_listing('aaaaaaaa-0000-0000-0000-000000000001', 'verified', 'Looks complete');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'PRIMARY_CREDENTIAL_NOT_VERIFIED' then raise; end if;
  raise notice 'ok - listing cannot be verified before its licence';
end $$;
do $$ begin
  perform public.specialist_review_credential('aaaaaaaa-0000-0000-0000-0000000000c1', 'verified', 'prc_online', '');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'NOTES_REQUIRED' then raise; end if;
  raise notice 'ok - verification needs a note on how it was checked';
end $$;
select public.specialist_review_credential('aaaaaaaa-0000-0000-0000-0000000000c1', 'verified', 'prc_online', 'Checked on PRC online verification');
select public.specialist_review_listing('aaaaaaaa-0000-0000-0000-000000000001', 'verified', 'Licence verified; profile reviewed');
select pg_temp.assert((select count(*) from public.specialist_verifications where specialist_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 3, 'submission and reviews are logged');

-- Parent view: listing visible, credential details private, licence masked
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.specialists) = 1, 'verified listing visible to parents');
select pg_temp.assert((select count(*) from public.specialist_credentials) = 0, 'credential records (numbers, documents) are private');
select pg_temp.assert((select count(*) from public.specialist_public_credentials('aaaaaaaa-0000-0000-0000-000000000001')) = 1, 'only verified credentials are shown publicly');
select pg_temp.assert((select bool_and(number_hint not like '%0123456%') from public.specialist_public_credentials('aaaaaaaa-0000-0000-0000-000000000001')), 'licence number is masked');
select pg_temp.assert(not exists (select 1 from public.specialist_public_credentials('aaaaaaaa-0000-0000-0000-000000000001') where credential_type = 'autism_training'),
  'verified licence does not imply verified autism training');
select pg_temp.assert((select count(*) from public.specialist_search(p_category => 'developmental-pediatrician')) = 1, 'search by category');
select pg_temp.assert((select count(*) from public.specialist_search(p_concern => 'autism_assessment')) = 1, 'search by autism assessment');
select pg_temp.assert((select count(*) from public.specialist_search(p_region => 'R7')) = 0, 'search by region');
select pg_temp.assert((select count(*) from public.specialist_search(p_available => true)) = 0, 'unverified hours are not "verified availability"');
select pg_temp.assert((select distance_km from public.specialist_search(p_lat => 14.6, p_lng => 121.0)) < 10, 'location-aware distance');
insert into public.specialist_favorites (specialist_id) values ('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.specialist_favorites) = 0, 'saved specialists are private');

-- Parent accounts cannot create specialist listings
do $$ begin
  insert into public.specialists (user_id, category_id, full_name)
    select '00000000-0000-0000-0000-00000000000b', id, 'Parent Listing' from public.specialist_categories where slug = 'speech-language-pathologist';
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - parent accounts cannot create professional listings'; end $$;
-- An admin can change an account to professional
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select public.admin_set_user('00000000-0000-0000-0000-00000000000f', 'professional', 'free', false);
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-00000000000f', 'superuser', 'free', false); raise exception 'expected invalid role';
exception when others then if sqlerrm <> 'Invalid role' then raise; end if; raise notice 'ok - only known roles can be assigned'; end $$;
-- Scope: therapy professions cannot list autism assessment
select pg_temp.as_user('00000000-0000-0000-0000-00000000000f', 'parent.f@example.com');
insert into public.specialists (id, user_id, category_id, full_name)
  select 'aaaaaaaa-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000f', id, 'Sample SLP' from public.specialist_categories where slug = 'speech-language-pathologist';
do $$ begin
  insert into public.specialist_services (specialist_id, service) values ('aaaaaaaa-0000-0000-0000-000000000002', 'autism_assessment');
  raise exception 'expected scope error';
exception when others then
  if sqlerrm <> 'SERVICE_NOT_IN_SCOPE' then raise; end if;
  raise notice 'ok - non-diagnosing professions cannot list autism assessment';
end $$;

-- Identity change sends a verified listing back to review; fee edits clear verification
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
update public.specialists set full_name = 'Dr. Maria Santos-Reyes' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.assert((select status from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'under_review', 'name change needs re-verification');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.specialists) = 0, 'listing under review is hidden');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select public.specialist_review_listing('aaaaaaaa-0000-0000-0000-000000000001', 'verified', 'Name change confirmed with PRC record');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
update public.specialists set fee_min = 2500, fee_max = 3000, accepts_app_requests = true, accepts_record_sharing = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select public.specialist_verify_detail('fees', 'aaaaaaaa-0000-0000-0000-000000000001', true, 'Confirmed with clinic by phone');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
update public.specialists set fee_max = 3500 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.assert((select fees_verified_at is null from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'changing fees clears fee verification');

-- Appointment request in the app
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
insert into public.appointment_requests (id, child_id, specialist_id, channel, child_label, reason, status, concerns)
  values ('aaaaaaaa-0000-0000-0000-0000000000e1', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'in_app', 'Ami', 'Speech concerns', 'confirmed', array['speech_delay']);

select pg_temp.assert((select status from public.appointment_requests where id = 'aaaaaaaa-0000-0000-0000-0000000000e1') = 'sent', 'parent cannot pre-confirm a request');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.appointment_requests) = 0, 'other parents cannot see requests');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
select pg_temp.assert((select count(*) from public.appointment_requests) = 1, 'professional sees requests sent to them');
select pg_temp.assert((select count(*) from public.notifications where title = 'New appointment request') = 1, 'professional is notified');
select pg_temp.assert((select count(*) from public.child_profiles) = 0, 'a request does not expose the child profile');
do $$ begin
  update public.appointment_requests set status = 'confirmed' where id = 'aaaaaaaa-0000-0000-0000-0000000000e1';
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'CONFIRMED_TIME_REQUIRED' then raise; end if;
  raise notice 'ok - confirming needs a date and time';
end $$;
update public.appointment_requests set status = 'confirmed', confirmed_starts_at = now() + interval '7 days', confirmed_mode = 'in_person',
  professional_message = 'See you Tuesday', reason = 'changed by pro' where id = 'aaaaaaaa-0000-0000-0000-0000000000e1';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select reason from public.appointment_requests where id = 'aaaaaaaa-0000-0000-0000-0000000000e1') = 'Speech concerns', 'professional cannot edit the parent''s request');
select pg_temp.assert((select count(*) from public.appointments where specialist_id = 'aaaaaaaa-0000-0000-0000-000000000001' and status = 'scheduled') = 1, 'confirmed request becomes an appointment');

-- Consent-based record sharing
do $$ begin
  insert into public.child_record_shares (child_id, specialist_id, child_label, expires_at) values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'Ami', now() + interval '2 years');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'INVALID_EXPIRY' then raise; end if;
  raise notice 'ok - shares must expire within a year';
end $$;
insert into public.child_record_shares (id, child_id, specialist_id, child_label, expires_at, records_from)
  values ('aaaaaaaa-0000-0000-0000-0000000000d1', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'Ami', now() + interval '30 days', current_date - 365);
insert into public.shared_record_permissions (share_id, record_type) values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'milestones');
-- Condition records: parent-entered, child-scoped
insert into public.child_diagnosis_profiles (child_id, condition, info_status, professional_name, source)
  values ('11111111-1111-1111-1111-111111111111', 'asd', 'under_assessment', 'Dr. Sample', 'parent');
select pg_temp.assert((select source from public.child_diagnosis_profiles where child_id = '11111111-1111-1111-1111-111111111111' and condition = 'asd') = 'parent', 'condition records are always parent-entered');
do $$ begin
  insert into public.child_diagnosis_profiles (child_id, condition, info_status) values ('11111111-1111-1111-1111-111111111111', 'asd', 'diagnosed');
  raise exception 'expected error';
exception when unique_violation then raise notice 'ok - one record per condition per child';
end $$;
do $$ begin
  insert into public.child_diagnosis_profiles (child_id, condition, info_status) values ('11111111-1111-1111-1111-111111111111', 'other', 'parent_concern');
  raise exception 'expected error';
exception when check_violation then raise notice 'ok - "other" needs a label';
end $$;
insert into public.shared_record_permissions (share_id, record_type) values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'profile_summary');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
do $$ begin
  insert into public.child_record_shares (child_id, specialist_id, child_label, expires_at) values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'X', now() + interval '1 day');
  raise exception 'expected error';
exception when others then
  if sqlerrm not like '%row-level security%' and sqlerrm <> 'ONLY_OWNER_CAN_SHARE' then raise; end if;
  raise notice 'ok - only the child''s parent can share records';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
select pg_temp.assert(jsonb_array_length(public.specialist_shared_records('aaaaaaaa-0000-0000-0000-0000000000d1', 'milestones') -> 'milestones') = 1, 'professional reads shared milestones');
select pg_temp.assert(jsonb_array_length(public.specialist_shared_records('aaaaaaaa-0000-0000-0000-0000000000d1', 'profile_summary') -> 'conditions') = 1, 'shared profile summary includes parent-entered conditions');
select pg_temp.assert((select count(*) from public.child_diagnosis_profiles) = 0, 'professional cannot read condition records directly');
do $$ begin
  perform public.specialist_shared_records('aaaaaaaa-0000-0000-0000-0000000000d1', 'feeding');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'RECORD_TYPE_NOT_SHARED' then raise; end if;
  raise notice 'ok - professional cannot read record types the parent did not tick';
end $$;
select pg_temp.assert((select count(*) from public.feeding_observations) = 0 and (select count(*) from public.developmental_milestones) = 0,
  'professional has no direct access to child tables');
insert into public.professional_notes (id, share_id, specialist_id, child_id, note_type, title, body)
  values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'therapy_goal', 'Request with gestures', 'Use reach + look to request preferred items');
select pg_temp.assert((select specialist_id = 'aaaaaaaa-0000-0000-0000-000000000001' and child_id = '11111111-1111-1111-1111-111111111111' and goal_status = 'active'
  from public.professional_notes where id = 'aaaaaaaa-0000-0000-0000-0000000000f1'), 'note is tied to the share, not to ids the professional supplies');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.professional_notes) = 0, 'private clinical notes stay with the professional');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
update public.professional_notes set shared_with_parent = true where id = 'aaaaaaaa-0000-0000-0000-0000000000f1';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.professional_notes) = 1, 'parent sees notes the professional shared');
select pg_temp.assert((select count(*) from public.professional_access_logs where action = 'view') = 2
  and (select count(*) from public.professional_access_logs where action like 'note_%') = 2, 'every professional access is logged for the parent');
update public.child_record_shares set status = 'revoked' where id = 'aaaaaaaa-0000-0000-0000-0000000000d1';
update public.child_record_shares set status = 'active' where id = 'aaaaaaaa-0000-0000-0000-0000000000d1';
select pg_temp.assert((select status from public.child_record_shares where id = 'aaaaaaaa-0000-0000-0000-0000000000d1') = 'revoked', 'a revoked share cannot be reactivated');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
do $$ begin
  perform public.specialist_shared_records('aaaaaaaa-0000-0000-0000-0000000000d1', 'milestones');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'SHARE_NOT_ACTIVE' then raise; end if;
  raise notice 'ok - revoking stops access immediately';
end $$;
do $$ begin
  insert into public.professional_notes (share_id, specialist_id, child_id, note_type, title, body)
    values ('aaaaaaaa-0000-0000-0000-0000000000d1', 'aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'progress', 'x', 'after revoke');
  raise exception 'expected error';
exception when others then
  if sqlerrm not like '%row-level security%' and sqlerrm <> 'SHARE_NOT_ACTIVE' then raise; end if;
  raise notice 'ok - no new notes after revocation';
end $$;

-- Booking: schedule, free slots, double-booking protection, status flow
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
insert into public.specialist_booking_settings (specialist_id, enabled, slot_minutes, min_notice_hours, max_days_ahead, fee_online)
  values ('aaaaaaaa-0000-0000-0000-000000000001', true, 60, 0, 30, 1500);
insert into public.specialist_availability (specialist_id, weekday, start_time, end_time, mode)
  select 'aaaaaaaa-0000-0000-0000-000000000001', d, '09:00', '12:00', 'online' from generate_series(0, 6) d;
insert into public.specialist_breaks (specialist_id, start_time, end_time, label) values ('aaaaaaaa-0000-0000-0000-000000000001', '10:00', '11:00', 'Break');
insert into public.specialist_blocked_dates (specialist_id, blocked_on) values ('aaaaaaaa-0000-0000-0000-000000000001', (now() at time zone 'Asia/Manila')::date + 3);
create temp table bk_day as select (now() at time zone 'Asia/Manila')::date + 2 as d;
grant select on bk_day to authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.specialist_breaks) = 0, 'parents cannot see a professional''s breaks');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.specialist_open_slots('aaaaaaaa-0000-0000-0000-000000000001', (select d from bk_day), (select d from bk_day), 'online')) = 2,
  'free slots follow weekly hours and skip breaks');
select pg_temp.assert((select count(*) from public.specialist_open_slots('aaaaaaaa-0000-0000-0000-000000000001', (select d + 1 from bk_day), (select d + 1 from bk_day), 'online')) = 0,
  'blocked dates have no slots');
do $$ begin
  insert into public.appointment_bookings (parent_id, child_id, specialist_id, mode, starts_at, ends_at, child_label, reason)
  values ('00000000-0000-0000-0000-00000000000a', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'online', now() + interval '2 days', now() + interval '2 days 1 hour', 'Ami', 'direct insert');
  raise exception 'expected error';
exception when insufficient_privilege then raise notice 'ok - bookings cannot be inserted directly';
end $$;
create temp table bk as select public.book_slot('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
  ((select d from bk_day) + time '09:00') at time zone 'Asia/Manila', 'online', 'consultation', 'Ami', array['speech_delay'], 'Speech check') as id;
grant select on bk to authenticated;
select pg_temp.assert((select status from public.appointment_bookings where id = (select id from bk)) = 'pending', 'a new booking waits for the professional');
select pg_temp.assert((select fee_quoted from public.appointment_bookings where id = (select id from bk)) = 1500, 'booking keeps the quoted fee');
do $$ begin
  perform public.book_slot('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
    ((select d from bk_day) + time '09:00') at time zone 'Asia/Manila', 'online', null, 'Ami', '{}', 'Second try');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'SLOT_UNAVAILABLE' then raise; end if;
  raise notice 'ok - a taken slot cannot be booked again';
end $$;
do $$ begin
  perform public.book_slot('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
    ((select d from bk_day) + time '10:00') at time zone 'Asia/Manila', 'online', null, 'Ami', '{}', 'During break');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'SLOT_UNAVAILABLE' then raise; end if;
  raise notice 'ok - times outside free slots are rejected';
end $$;
do $$ begin
  perform public.booking_update((select id from bk), 'confirm');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'INVALID_ACTION' then raise; end if;
  raise notice 'ok - parents cannot confirm their own booking';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.appointment_bookings) = 0, 'other parents cannot see bookings');
do $$ begin
  perform public.booking_update((select id from bk), 'cancel');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'Forbidden' then raise; end if;
  raise notice 'ok - other parents cannot change bookings';
end $$;

-- the database itself refuses overlapping active bookings
reset role;
do $$ begin
  insert into public.appointment_bookings (parent_id, child_id, specialist_id, mode, starts_at, ends_at, child_label, reason)
  select parent_id, child_id, specialist_id, mode, starts_at + interval '30 minutes', ends_at + interval '30 minutes', 'X', 'overlap' from public.appointment_bookings where id = (select id from bk);
  raise exception 'expected error';
exception when exclusion_violation then raise notice 'ok - overlapping bookings are impossible at the database level';
end $$;
set role authenticated;

select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
select public.booking_update((select id from bk), 'confirm', 'See you then');
select pg_temp.assert((select status from public.appointment_bookings where id = (select id from bk)) = 'confirmed', 'professional confirms the booking');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.appointments a join public.appointment_bookings b on b.appointment_id = a.id where b.id = (select id from bk)) = 1,
  'confirmed booking appears in the child''s calendar');
select public.booking_update((select id from bk), 'request_reschedule', 'Can we do 11?', ((select d from bk_day) + time '11:00') at time zone 'Asia/Manila');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
select public.booking_update((select id from bk), 'accept_reschedule');
select pg_temp.assert((select starts_at from public.appointment_bookings where id = (select id from bk)) = ((select d from bk_day) + time '11:00') at time zone 'Asia/Manila',
  'accepted reschedule moves the booking');
select pg_temp.assert((select count(*) from public.appointment_status_history where booking_id = (select id from bk)) = 4, 'every status change is kept in the history');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.specialist_open_slots('aaaaaaaa-0000-0000-0000-000000000001', (select d from bk_day), (select d from bk_day), 'online')) = 1,
  'the old time is free again after a reschedule');
select public.booking_update((select id from bk), 'cancel', 'Child is sick');
select pg_temp.assert((select a.status from public.appointments a join public.appointment_bookings b on b.appointment_id = a.id where b.id = (select id from bk)) = 'cancelled',
  'cancelling updates the calendar');

-- Messages: participants only, relationship required, reports and blocks
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
do $$ begin
  perform public.open_conversation('aaaaaaaa-0000-0000-0000-000000000001');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'NO_RELATIONSHIP' then raise; end if;
  raise notice 'ok - parents can message only professionals they booked or shared with';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
create temp table cv as select public.open_conversation('aaaaaaaa-0000-0000-0000-000000000001', null, (select id from bk)) as id;
grant select on cv to authenticated;
select pg_temp.assert(public.open_conversation('aaaaaaaa-0000-0000-0000-000000000001') = (select id from cv), 'one conversation per parent and professional');
select public.send_message((select id from cv), 'Hello doctor, a question about the visit.');
do $$ begin
  insert into public.messages (conversation_id, sender_id, body) values ((select id from cv), '00000000-0000-0000-0000-00000000000a', 'direct');
  raise exception 'expected error';
exception when insufficient_privilege then raise notice 'ok - messages cannot be inserted directly';
end $$;
do $$ begin
  perform public.send_message((select id from cv), 'x', null, '00000000-0000-0000-0000-000000000000/evil.pdf', 'evil.pdf', 'application/pdf', 10);
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'INVALID_ATTACHMENT' then raise; end if;
  raise notice 'ok - attachments must live in the conversation folder';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.messages) = 0 and (select count(*) from public.conversations) = 0, 'non-participants cannot read conversations');
do $$ begin
  perform public.send_message((select id from cv), 'intruder');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'Forbidden' then raise; end if;
  raise notice 'ok - non-participants cannot send';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
select pg_temp.assert((select unread from public.my_unread_messages() where conversation_id = (select id from cv)) = 1, 'unread count for the professional');
select pg_temp.assert((select count(*) from public.notifications where kind = 'message' and read_at is null) = 1, 'message notification created');
select public.send_message((select id from cv), 'Second ping 1');
select public.mark_conversation_read((select id from cv));
select pg_temp.assert(coalesce((select unread from public.my_unread_messages() where conversation_id = (select id from cv)), 0) = 0, 'reading clears unread');
select pg_temp.assert((select count(*) from public.notifications where kind = 'message' and read_at is null) = 0, 'reading clears the message notification');
select public.report_message((select id from public.messages where body like 'Hello doctor%'), 'spam', 'test');
select public.block_messages('00000000-0000-0000-0000-00000000000a', true);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
do $$ begin
  perform public.send_message((select id from cv), 'after block');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'BLOCKED' then raise; end if;
  raise notice 'ok - blocked users cannot send messages';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select pg_temp.assert((select count(*) from public.messages) = 0, 'admins cannot browse conversations');
do $$ begin
  perform public.admin_review_message_report((select id from public.message_reports limit 1), 'short');
  raise exception 'expected error';
exception when others then
  if sqlerrm <> 'REASON_REQUIRED' then raise; end if;
  raise notice 'ok - admin needs a written reason to view a reported message';
end $$;
select pg_temp.assert((public.admin_review_message_report((select id from public.message_reports limit 1), 'Reviewing a spam report') -> 'message' ->> 'body') like 'Hello doctor%',
  'admin sees the reported message through the review function');
select pg_temp.assert((select count(*) from public.audit_logs where action = 'admin_view' and table_name = 'messages') = 1, 'admin message views are audited');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
insert into public.notification_preferences (user_id, appointments) values ('00000000-0000-0000-0000-00000000000a', false);
insert into public.notifications (user_id, kind, title) values ('00000000-0000-0000-0000-00000000000a', 'appointment', 'muted');
select pg_temp.assert((select count(*) from public.notifications where title = 'muted') = 0, 'notification preferences are respected');

select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
-- Storage: credential documents are private to the professional and admins
insert into storage.objects (bucket_id, name) values ('specialist-credentials', 'aaaaaaaa-0000-0000-0000-000000000001/licence.pdf');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from storage.objects where bucket_id = 'specialist-credentials') = 0, 'parents cannot see credential documents');

-- Expiry monitoring
reset role;
-- simulate time passing (bypassing the edit guard, which would otherwise reset the credential to pending)
select set_config('littlesteps.internal', 'on', false);
update public.specialist_credentials set expires_on = current_date - 1 where id = 'aaaaaaaa-0000-0000-0000-0000000000c1';
select set_config('littlesteps.internal', '', false);
set role authenticated;
select pg_temp.assert((select count(*) from public.specialists) = 0, 'expired licence hides the listing immediately');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select pg_temp.assert(public.specialist_check_expiry() = 1, 'expiry check marks expired credentials');
select pg_temp.assert((select status from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 'expired', 'listing status becomes expired');

-- Condition records: other parents see nothing; edits keep the child fixed
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.child_diagnosis_profiles) = 0, 'other parents cannot see condition records');
do $$ begin
  insert into public.child_diagnosis_profiles (child_id, condition, info_status) values ('11111111-1111-1111-1111-111111111111', 'adhd', 'diagnosed');
  raise exception 'expected error';
exception when insufficient_privilege then raise notice 'ok - other parents cannot add condition records';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
update public.child_diagnosis_profiles set info_status = 'diagnosed', child_id = (select id from public.child_profiles where owner_id = '00000000-0000-0000-0000-00000000000a' and id <> '11111111-1111-1111-1111-111111111111' limit 1)
  where condition = 'asd';
select pg_temp.assert((select child_id from public.child_diagnosis_profiles where condition = 'asd') = '11111111-1111-1111-1111-111111111111', 'condition record cannot be moved to another child');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select pg_temp.assert((select count(*) from public.audit_logs where table_name = 'child_diagnosis_profiles') >= 2, 'condition changes audited');

-- Phase 5: analytics, recruitment, founding, support, export, deletion
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select pg_temp.assert((public.admin_platform_stats() ->> 'parents')::int >= 2, 'admin platform stats');
insert into public.recruitment_prospects (full_name, profession, city, status) values ('Dra. Test Prospect', 'Developmental pediatrician', 'Cebu City', 'prospect');
update public.recruitment_prospects set status = 'contacted' where full_name = 'Dra. Test Prospect';
select pg_temp.assert((select count(*) from public.recruitment_activity where kind = 'status' and to_status = 'contacted') = 1, 'recruitment status changes are logged');
select public.admin_set_founding('aaaaaaaa-0000-0000-0000-000000000001', true);
select pg_temp.assert((select founding_professional and founding_since is not null from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'admin can mark a Founding Professional');
select pg_temp.as_user('00000000-0000-0000-0000-000000000009', 'pro.g@example.com');
update public.specialists set founding_professional = false where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.assert((select founding_professional from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'professionals cannot change the founding flag');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select count(*) from public.recruitment_prospects) = 0, 'parents cannot see the recruitment CRM');
do $$ begin perform public.admin_platform_stats(); raise exception 'expected error';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - parents cannot see platform analytics'; end $$;
insert into public.support_requests (category, subject, body) values ('billing', 'Question about Plus', 'How do I renew my plan?');
do $$ begin
  insert into public.support_requests (user_id, category, subject, body) values ('00000000-0000-0000-0000-00000000000a', 'other', 'spoof', 'spoofed request');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - support requests cannot be filed for someone else';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
select pg_temp.assert((select count(*) from public.support_requests) = 0, 'support requests are private');
select pg_temp.assert((public.export_my_data() -> 'child_profiles') is not null and (public.export_my_data() -> 'feeding_observations') is not null, 'export includes the parent''s children and records');
select pg_temp.assert(not ((public.export_my_data()::text) like '%Papa B%'), 'export excludes other parents'' data');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d', 'admin.d@example.com');
select public.admin_reply_support((select id from public.support_requests limit 1), 'resolved', 'Go to Plan and billing, then Renew now.');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'parent.b@example.com');
select pg_temp.assert((select admin_reply is not null and status = 'resolved' from public.support_requests limit 1), 'support reply visible to the parent');


-- ===========================================================================
-- Subscription plans: Free gates, AI Support Credits, expiry
-- ===========================================================================
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'parent.e@example.com');
-- relist the test professional (an earlier test expired the licence)
select set_config('littlesteps.internal', 'on', false);
update public.specialist_credentials set status = 'verified', expires_on = current_date + 400 where id = 'aaaaaaaa-0000-0000-0000-0000000000c1';
update public.specialists set status = 'verified' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select set_config('littlesteps.internal', '', false);
select pg_temp.assert(public.specialist_listed('aaaaaaaa-0000-0000-0000-000000000001'), 'test professional listed again');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1', 'parent.e@example.com');
select pg_temp.assert((select subscription_tier from public.users where id = '00000000-0000-0000-0000-0000000000e1') = 'free', 'new parent starts on Free');
select pg_temp.assert(not public.plus_access(), 'free parent has no Plus access');
insert into public.child_profiles (id, owner_id, name, birthday) values ('eeeeeeee-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000e1', 'Tala', '2022-05-01');
do $$ begin
  insert into public.child_profiles (owner_id, name, birthday) values ('00000000-0000-0000-0000-0000000000e1', 'Second', '2022-01-01');
  raise exception 'expected limit error';
exception when others then if sqlerrm not like 'CHILD_LIMIT_REACHED%' then raise; end if; raise notice 'ok - free parent can create only one child';
end $$;
-- AI credits: 20 a month, reserve/settle, refunds, duplicates, never negative
select pg_temp.assert((public.my_ai_credits() ->> 'allowance')::int = 20, 'free parent gets 20 AI credits');
select pg_temp.assert(public.reserve_ai_credit('e1000000-0000-0000-0000-000000000001') = 19, 'credit reserved');
do $$ begin perform public.reserve_ai_credit('e1000000-0000-0000-0000-000000000001'); raise exception 'expected duplicate error';
exception when others then if sqlerrm <> 'DUPLICATE_REQUEST' then raise; end if; raise notice 'ok - same request is never charged twice'; end $$;
select public.settle_ai_credit('e1000000-0000-0000-0000-000000000001', false);
select pg_temp.assert((public.my_ai_credits() ->> 'remaining')::int = 20, 'failed request is refunded');
do $$ begin perform public.settle_ai_credit('e1000000-0000-0000-0000-000000000001', true); raise exception 'expected error';
exception when others then if sqlerrm <> 'NOT_RESERVED' then raise; end if; raise notice 'ok - a settled request cannot be charged later'; end $$;
do $$ declare i int; begin
  for i in 1..20 loop
    perform public.reserve_ai_credit(gen_random_uuid());
  end loop;
end $$;
update public.ai_credit_events set status = 'charged' where false;  -- no update policy: no effect
select pg_temp.assert((public.my_ai_credits() ->> 'remaining')::int = 0, 'allowance used up');
do $$ begin perform public.reserve_ai_credit(gen_random_uuid()); raise exception 'expected limit';
exception when others then if sqlerrm <> 'AI_LIMIT_REACHED' then raise; end if; raise notice 'ok - no negative balance'; end $$;
select pg_temp.assert((select count(*) from public.ai_credit_events) = 21, 'usage history visible to the parent');
do $$ begin
  insert into public.ai_credit_events (user_id, request_id, period_start, status) values ('00000000-0000-0000-0000-0000000000e1', gen_random_uuid(), current_date, 'refunded');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - credits cannot be written from the browser'; end $$;
-- no rollover: last month's usage does not count, and there is no carried balance
reset role;
update public.ai_credit_events set period_start = (public.ai_credit_period() - interval '1 month')::date where user_id = '00000000-0000-0000-0000-0000000000e1';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1', 'parent.e@example.com');
select pg_temp.assert((public.my_ai_credits() ->> 'remaining')::int = 20, 'new month: fresh 20 credits, no rollover');
-- Find a Specialist, booking, messaging, sharing: Plus only
select pg_temp.assert((select count(*) from public.specialists) = 0, 'free parent cannot see specialist profiles');
select pg_temp.assert((select count(*) from public.specialist_clinics) = 0, 'free parent cannot see clinic details');
select pg_temp.assert((select count(*) from public.specialist_search()) = 0, 'free parent cannot search the directory');
select pg_temp.assert((select count(*) from public.specialist_public_credentials('aaaaaaaa-0000-0000-0000-000000000001')) = 0, 'free parent cannot see credentials');
do $$ begin
  insert into public.conversations (parent_id, specialist_id) values ('00000000-0000-0000-0000-0000000000e1', 'aaaaaaaa-0000-0000-0000-000000000001');
  raise exception 'expected error';
exception when others then if sqlerrm <> 'PLUS_REQUIRED' then raise; end if; raise notice 'ok - free parent cannot start a conversation with a professional'; end $$;
do $$ begin
  insert into public.appointment_bookings (parent_id, child_id, specialist_id, mode, starts_at, ends_at, child_label)
  values ('00000000-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'online', now() + interval '3 days', now() + interval '3 days 1 hour', 'Tala');
  raise exception 'expected error';
exception when others then if sqlerrm <> 'PLUS_REQUIRED' then raise; end if; raise notice 'ok - free parent cannot book'; end $$;
do $$ begin
  insert into public.appointment_requests (parent_id, child_id, specialist_id) values ('00000000-0000-0000-0000-0000000000e1', 'eeeeeeee-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001');
  raise exception 'expected error';
exception when others then if sqlerrm <> 'PLUS_REQUIRED' then raise; end if; raise notice 'ok - free parent cannot request appointments'; end $$;
-- Parent Circle and premium activities: Plus only
insert into public.community_members (user_id, display_name, accepted_guidelines_at) values ('00000000-0000-0000-0000-0000000000e1', 'Parent E', now());
do $$ begin
  insert into public.community_posts (author_id, body) values ('00000000-0000-0000-0000-0000000000e1', 'Hello everyone, first post here');
  raise exception 'expected RLS error';
exception when insufficient_privilege then raise notice 'ok - free parent cannot post in Parent Circle'; end $$;
select pg_temp.assert((select count(*) from public.community_posts) = 0, 'free parent cannot read Parent Circle');
select pg_temp.assert((select count(*) from public.activity_library where is_premium) = 0, 'premium activities hidden on Free');
select pg_temp.assert((select count(*) from public.activity_library where not is_premium) >= 20, 'free activities still available');

-- Plus (Parent A): yearly gets 300 every month, sees everything
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a', 'parent.a@example.com');
reset role;
insert into public.subscriptions (user_id, billing_cycle, status, current_period_start, current_period_end)
values ('00000000-0000-0000-0000-00000000000a', 'yearly', 'active', now() - interval '40 days', now() + interval '325 days')
on conflict (user_id) do update set billing_cycle = 'yearly', status = 'active', current_period_start = excluded.current_period_start, current_period_end = excluded.current_period_end;
set role authenticated;
select pg_temp.assert(public.plus_access(), 'active yearly Plus has access');
select pg_temp.assert((public.my_ai_credits() ->> 'allowance')::int = 300, 'yearly Plus gets 300 credits this month');
select pg_temp.assert((select count(*) from public.activity_library where is_premium) > 0, 'Plus sees premium activities');
select pg_temp.assert((select count(*) from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 1, 'Plus sees verified professionals');
create temp table before_expiry as select
  (select count(*) from public.child_profiles where owner_id = '00000000-0000-0000-0000-00000000000a') kids,
  (select count(*) from public.appointment_bookings where parent_id = '00000000-0000-0000-0000-00000000000a') bookings,
  (select count(*) from public.messages) msgs;

-- Paid period ends (before the daily job runs): access stops at once, data stays
reset role;
update public.subscriptions set current_period_end = now() - interval '1 minute' where user_id = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select pg_temp.assert(not public.plus_access(), 'Plus ends exactly at the end of the paid period');
select pg_temp.assert((public.my_ai_credits() ->> 'allowance')::int = 20, 'expired Plus returns to 20 credits');
select pg_temp.assert((select kids from before_expiry) = (select count(*) from public.child_profiles where owner_id = '00000000-0000-0000-0000-00000000000a'), 'children preserved after expiry');
select pg_temp.assert((select bookings from before_expiry) = (select count(*) from public.appointment_bookings where parent_id = '00000000-0000-0000-0000-00000000000a'), 'appointments preserved after expiry');
select pg_temp.assert((select msgs from before_expiry) = (select count(*) from public.messages), 'messages preserved after expiry');
select pg_temp.assert((select count(*) from public.specialists where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 1, 'professional you booked stays visible in your history');
do $$ begin
  insert into public.messages (conversation_id, sender_id, body) select id, '00000000-0000-0000-0000-00000000000a', 'After expiry' from public.conversations where parent_id = '00000000-0000-0000-0000-00000000000a' limit 1;
  raise exception 'expected error';
exception when others then if sqlerrm <> 'PLUS_REQUIRED' then raise; end if; raise notice 'ok - expired Plus cannot send new messages'; end $$;
do $$ begin
  insert into public.child_profiles (owner_id, name, birthday) values ('00000000-0000-0000-0000-00000000000a', 'Another', '2022-01-01');
  raise exception 'expected limit';
exception when others then if sqlerrm not like 'CHILD_LIMIT_REACHED%' then raise; end if; raise notice 'ok - expired Plus cannot add children'; end $$;
-- the daily job moves the account to Free and keeps the data
reset role;
select set_config('request.jwt.claim.sub', '', false);
select public.process_subscriptions();
select pg_temp.assert((select subscription_tier from public.users where id = '00000000-0000-0000-0000-00000000000a') = 'free', 'expired subscription returns the account to Free');
select pg_temp.assert((select count(*) from public.child_profiles where owner_id = '00000000-0000-0000-0000-00000000000a') = (select kids from before_expiry), 'no child data deleted on downgrade');

-- Account deletion removes the account and everything it owns
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.assert(not exists (select 1 from public.users where id = '00000000-0000-0000-0000-00000000000b')
  and not exists (select 1 from public.community_members where user_id = '00000000-0000-0000-0000-00000000000b')
  and not exists (select 1 from public.support_requests where user_id = '00000000-0000-0000-0000-00000000000b'), 'account deletion cascades');
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.assert(not exists (select 1 from public.child_profiles where owner_id = '00000000-0000-0000-0000-00000000000a'), 'deleting a parent deletes their children''s records');

-- Staff roles: manager (admin without managing admins), viewer (read-only)
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000b1', 'manager@example.com', '{}'),
 ('00000000-0000-0000-0000-0000000000b2', 'viewer@example.com', '{}'),
 ('00000000-0000-0000-0000-0000000000b3', 'target@example.com', '{}');
update public.users set app_role = 'manager' where id = '00000000-0000-0000-0000-0000000000b1';
update public.users set app_role = 'viewer' where id = '00000000-0000-0000-0000-0000000000b2';
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1', 'manager@example.com');
select pg_temp.assert(public.is_admin() and public.is_staff() and not public.is_full_admin(), 'manager has admin access but is not a full admin');
select public.admin_set_user('00000000-0000-0000-0000-0000000000b3', 'viewer', 'free', false);
select pg_temp.assert((select app_role from public.users where id = '00000000-0000-0000-0000-0000000000b3') = 'viewer', 'manager can add a viewer');
select public.admin_set_user('00000000-0000-0000-0000-0000000000b3', 'reviewer', 'free', false);
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-0000000000b3', 'admin', 'free', false); raise exception 'expected error';
exception when others then if sqlerrm not like 'Only an admin%' then raise; end if; raise notice 'ok - manager cannot grant admin'; end $$;
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-0000000000b3', 'manager', 'free', false); raise exception 'expected error';
exception when others then if sqlerrm not like 'Only an admin%' then raise; end if; raise notice 'ok - manager cannot grant manager'; end $$;
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-00000000000d', 'admin', 'free', true); raise exception 'expected error';
exception when others then if sqlerrm not like 'Only an admin%' then raise; end if; raise notice 'ok - manager cannot disable an admin'; end $$;
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-0000000000b1', 'admin', 'free', false); raise exception 'expected error';
exception when others then if sqlerrm not like 'You cannot change your own role%' then raise; end if; raise notice 'ok - manager cannot promote themselves'; end $$;

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2', 'viewer@example.com');
select pg_temp.assert(not public.is_admin() and not public.is_staff(), 'viewer has no admin rights in a read-write request');
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-0000000000b3', 'parent', 'free', false); raise exception 'expected error';
exception when others then if sqlerrm <> 'Forbidden' then raise; end if; raise notice 'ok - viewer cannot change users'; end $$;
reset role;
begin read only;
set local role authenticated;
select pg_temp.assert(public.is_admin() and public.is_staff(), 'viewer can read like an admin in a read-only request');
select pg_temp.assert((select count(*) from public.users) > 3, 'viewer sees the user list');
do $$ begin perform public.admin_set_user('00000000-0000-0000-0000-0000000000b3', 'parent', 'free', false); raise exception 'expected error';
exception when read_only_sql_transaction then raise notice 'ok - viewer cannot write even inside a read-only request'; end $$;
commit;
select set_config('request.jwt.claim.sub', '', false);

\echo ALL RLS TESTS PASSED
