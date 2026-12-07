-- A professional must always be able to read their own listing. The existing policy checks the
-- row through a lookup function, which cannot see a row inserted by the same statement, so
-- "insert ... returning" on a new listing was refused as a permission error.
create policy specialists_select_own on public.specialists
  for select to authenticated
  using (user_id = (select auth.uid()));
