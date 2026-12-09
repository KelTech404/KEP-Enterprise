/*
# Restrict invite creation and the email normalizer to signed-in callers

1. Security
- Postgres grants EXECUTE on every new function to the implicit PUBLIC role,
  which is why an earlier `REVOKE ... FROM anon` had no effect on these two
  routines. This revokes the PUBLIC grant first, then re-grants only where
  needed.
- `create_ambassador_invite` is now callable only by `authenticated`; it still
  performs its own operator-role check internally.
- `normalize_ambassador_email` is a trigger helper and is not callable by any
  client role; triggers continue to fire because the table owner runs them.
*/

REVOKE ALL ON FUNCTION public.create_ambassador_invite(text, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_ambassador_invite(text, text, text, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.normalize_ambassador_email() FROM PUBLIC, anon, authenticated;
