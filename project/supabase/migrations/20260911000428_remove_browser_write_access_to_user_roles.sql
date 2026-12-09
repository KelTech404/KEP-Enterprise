/*
# Remove browser write access to the roles table

1. Security changes
   - The browser roles (`anon`, `authenticated`) held INSERT and UPDATE privileges
     on `public.user_roles`, the table that decides what every account is allowed
     to do. Only SELECT is needed: the app reads its own role and nothing more.
   - All privileges are revoked from `anon`, and `authenticated` is left with
     SELECT only. Role assignment continues to happen through the server-side
     routines and the staff management function, which run with elevated rights.

2. Important notes
   1. The sign-in flow reads the caller's own role and is unaffected.
*/

REVOKE ALL ON public.user_roles FROM anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
