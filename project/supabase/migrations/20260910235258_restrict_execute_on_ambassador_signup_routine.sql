/*
# Stop the browser from completing an ambassador signup directly

1. Security changes
   - Revoke EXECUTE on `complete_ambassador_signup(...)` from `anon` and
     `authenticated`. The routine already documents that it is meant to be called
     by the signup backend function with the service role key, and it performs no
     check on who called it: it claims an invite for whatever account id is passed
     in and then creates that account's profile and role.

2. Important notes
   1. The `service_role` keeps EXECUTE, so the ambassador signup backend flow is
      unaffected.
   2. The invite lookup routines (`validate_ambassador_invite`,
      `claim_ambassador_invite`) intentionally remain callable, because the public
      invite screen needs them before an account exists.
*/

REVOKE EXECUTE ON FUNCTION public.complete_ambassador_signup(text, uuid, text, text, text) FROM anon, authenticated;
