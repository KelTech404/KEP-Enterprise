/*
# Close administrative routines to anonymous callers

1. Background
   - In Postgres, every function is EXECUTE-able by PUBLIC by default. Revoking
     from `anon` alone does nothing while the PUBLIC grant remains, so the two
     routines locked down earlier in this audit were still reachable.

2. Security changes
   - EXECUTE is revoked from PUBLIC on every SECURITY DEFINER routine in the public
     schema, then granted back to `authenticated` only for the routines the signed-in
     app actually calls.
   - `create_staff_profile` and `complete_ambassador_signup` are granted to nobody:
     they are only invoked by server-side code holding the service role key.
   - `validate_ambassador_invite` and `claim_ambassador_invite` remain callable by
     anonymous visitors, because the public invite-acceptance page needs them.

3. Important notes
   1. Each routine still performs its own role check internally; this change removes
      the ability of an unauthenticated caller to reach them at all.
*/

DO $$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  END LOOP;
END $$;

GRANT EXECUTE ON FUNCTION public.user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_founder() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_program_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_location_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ambassador_owns_contact(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_all_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_staff_status(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_program_access(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_location_access(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_employee_tag(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_staff_profile(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_staff_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_ambassador_invite(text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_program_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_project_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_kcsv_location_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_guest_participant_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_guest_participant_id() TO authenticated;

GRANT EXECUTE ON FUNCTION public.validate_ambassador_invite(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ambassador_invite(text) TO anon, authenticated;
