/*
# Stop the browser from calling the profile and role creation routine directly

1. Security changes
   - Revoke EXECUTE on `create_staff_profile(...)` from `anon` and `authenticated`.
     The routine runs with owner rights and writes the `user_roles` table without
     checking who called it, so any caller could previously set any account's role
     (including founder). It is only ever meant to be called by the staff management
     backend function, which uses the service role.

2. Important notes
   1. The `service_role` keeps EXECUTE, so employee creation through the employee
      management screen is unaffected.
   2. Other owner-rights routines that call it internally continue to work, because
      internal calls run as the function owner rather than as the client role.
*/

REVOKE EXECUTE ON FUNCTION public.create_staff_profile(uuid, text, text, text, text, text[], text[]) FROM anon, authenticated;
