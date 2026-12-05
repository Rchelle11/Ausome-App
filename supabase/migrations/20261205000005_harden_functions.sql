-- Tighten who can call database functions through the API (Supabase advisor findings).
-- Postgres grants EXECUTE to PUBLIC by default; take that away and grant only what is needed.

-- Pin search_path on the remaining helper functions.
alter function public.set_updated_at() set search_path = public;
alter function public.try_uuid(text) set search_path = public;
alter function public.child_limit_for(text) set search_path = public;
alter function public.protect_child_owner() set search_path = public;

-- Trigger functions: never callable over the API. (Triggers still fire; EXECUTE is
-- only checked when a trigger is created.)
revoke execute on function
  public.audit_trigger(),
  public.enforce_child_limit(),
  public.handle_new_user(),
  public.protect_activity_review(),
  public.protect_user_fields(),
  public.track_milestone_status(),
  public.protect_child_owner(),
  public.set_updated_at()
from public, anon, authenticated;

-- Signed-in only: RLS helpers (used inside policies) and app RPCs. Each one checks
-- auth.uid() / is_admin() internally.
revoke execute on function
  public.accept_invitation(uuid),
  public.admin_set_user(uuid, text, text, boolean),
  public.admin_stats(),
  public.consume_ai_message(),
  public.has_child_access(uuid, text, boolean),
  public.is_admin(),
  public.is_child_owner(uuid),
  public.is_staff(),
  public.log_event(text, uuid, jsonb),
  public.child_limit_for(text),
  public.try_uuid(text),
  public.create_demo_child()
from public, anon;

grant execute on function
  public.accept_invitation(uuid),
  public.admin_set_user(uuid, text, text, boolean),
  public.admin_stats(),
  public.consume_ai_message(),
  public.has_child_access(uuid, text, boolean),
  public.is_admin(),
  public.is_child_owner(uuid),
  public.is_staff(),
  public.log_event(text, uuid, jsonb),
  public.child_limit_for(text),
  public.try_uuid(text),
  public.create_demo_child()
to authenticated;

-- The invitation page can be opened before signing in, so the preview stays public.
-- Anyone holding the unguessable token sees only the child's first name, the role,
-- the access level, the status and the invited email.
grant execute on function public.invitation_preview(uuid) to anon, authenticated;
