-- DEVELOPMENT ONLY — sample Parent Circle content for local testing.
-- Never run this against production. Every row is marked is_seed = true and
-- every text starts with "[Sample]", and the app shows a "Sample" badge on it.
-- The sample authors are placeholder accounts that cannot sign in.
--
--   psql "$LOCAL_DB_URL" -f supabase/seed_community_dev.sql

insert into auth.users (id, email, raw_user_meta_data) values
  ('5a000000-0000-0000-0000-000000000001', 'sample.parent1@example.invalid', '{"display_name":"Sample Parent 1"}'),
  ('5a000000-0000-0000-0000-000000000002', 'sample.parent2@example.invalid', '{"display_name":"Sample Parent 2"}')
on conflict (id) do nothing;

insert into public.community_members (user_id, display_name, accepted_guidelines_at) values
  ('5a000000-0000-0000-0000-000000000001', 'Sample Parent 1', now()),
  ('5a000000-0000-0000-0000-000000000002', 'Sample Parent 2', now())
on conflict (user_id) do nothing;

insert into public.community_group_members (group_id, user_id)
select g.id, u.id from public.community_groups g
cross join (values ('5a000000-0000-0000-0000-000000000001'::uuid), ('5a000000-0000-0000-0000-000000000002'::uuid)) as u(id)
where g.slug in ('autism-parents', 'parent-encouragement')
on conflict (group_id, user_id) do nothing;

insert into public.community_posts (author_id, category_id, group_id, post_type, title, body, is_seed)
select v.author::uuid, c.id, g.id, v.post_type, v.title, v.body, true
from (values
  ('5a000000-0000-0000-0000-000000000001', 'achievements', null, 'post', null, '[Sample] Today my daughter pointed at the cup when she wanted water. Small step, big smile!'),
  ('5a000000-0000-0000-0000-000000000002', 'feeding', null, 'question', '[Sample] New foods?', '[Sample] How do you introduce a new food without a meltdown at the table?'),
  ('5a000000-0000-0000-0000-000000000001', 'sensory-activities', null, 'post', null, '[Sample] Rice bin with cups and spoons kept us busy for 20 minutes this afternoon.'),
  ('5a000000-0000-0000-0000-000000000002', 'parent-support', 'parent-encouragement', 'post', null, '[Sample] Rough night. Reminding myself that hard days pass.')
) as v(author, category, grp, post_type, title, body)
join public.community_categories c on c.slug = v.category
left join public.community_groups g on g.slug = v.grp
where not exists (select 1 from public.community_posts p where p.body = v.body);

insert into public.community_comments (post_id, author_id, body, is_seed)
select p.id, '5a000000-0000-0000-0000-000000000001', '[Sample] We put one tiny piece of the new food on a separate plate, no pressure to eat it. Personal experience only.', true
from public.community_posts p
where p.title = '[Sample] New foods?'
  and not exists (select 1 from public.community_comments c where c.post_id = p.id);
