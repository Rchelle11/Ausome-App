-- Security advisor follow-ups.
alter function public.child_limit_for(text) set search_path = public;
-- Only signed-in members check Parent Circle access.
revoke execute on function public.community_has_plus() from public, anon;
grant execute on function public.community_has_plus() to authenticated;
-- Trigger function: never callable directly.
revoke execute on function public.guard_child_diagnosis() from public, anon, authenticated;
