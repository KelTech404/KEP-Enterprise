/*
# Stop exposing stored account passwords through the API

1. Security changes
   - Revoke SELECT on the `password` column of `demo_credentials` from the browser
     roles (`anon`, `authenticated`), so the plaintext passwords can no longer be
     downloaded with the public key.
   - Revoke INSERT, UPDATE and DELETE on `demo_credentials` from both browser roles.
     No write policy existed, so nothing in the app relied on these privileges.
   - The existing read policy stays in place: the login screen may still list the
     role, email and description of each test account.

2. Important notes
   1. The service role (used by the account setup backend function) is unaffected
      and can still write the table.
   2. Passwords that were previously readable must still be rotated by the owner;
      this migration only closes the exposure.
*/

REVOKE ALL ON public.demo_credentials FROM anon, authenticated;

GRANT SELECT (id, role, email, description, created_at) ON public.demo_credentials TO anon, authenticated;
