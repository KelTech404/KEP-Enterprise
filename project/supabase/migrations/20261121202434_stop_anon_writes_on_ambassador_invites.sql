/*
# Stop anonymous changes to ambassador invitations

1. Problem
  - `public.ambassador_invites` had a permissive anon UPDATE policy and table-wide
    write privileges, letting anyone reset an invite's claimed state, change its email
    or extend its expiry, which defeats the single-use and expiry checks.

2. Changes
  - Drop the policy `anon_update_invite_claim`.
  - Revoke INSERT, UPDATE and DELETE on `ambassador_invites` from `anon`.
  - Revoke UPDATE and DELETE from `authenticated`: invites are only ever written by the
    privileged routines, which run with definer rights.
  - Return `claim_ambassador_invite(text)` to SECURITY DEFINER and make its claim atomic
    by driving it from the UPDATE itself rather than a read followed by a write.

3. Security notes
  - Two concurrent callers can no longer both pass the single-use check: the row is
    claimed by a conditional UPDATE and only the winning statement returns a row.
*/

DROP POLICY IF EXISTS "anon_update_invite_claim" ON public.ambassador_invites;

REVOKE INSERT, UPDATE, DELETE ON public.ambassador_invites FROM anon;
REVOKE UPDATE, DELETE ON public.ambassador_invites FROM authenticated;

CREATE OR REPLACE FUNCTION public.claim_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_exists boolean;
BEGIN
  SELECT true INTO v_exists FROM public.ambassador_invites WHERE token = p_token;
  IF v_exists IS NULL THEN
    RAISE EXCEPTION 'Invalid invite token';
  END IF;

  RETURN QUERY
  UPDATE public.ambassador_invites AS i
     SET claimed_at = now()
   WHERE i.token = p_token
     AND i.claimed_at IS NULL
     AND i.claimed_by IS NULL
     AND i.expires_at >= now()
  RETURNING i.full_name, i.email, i.program_affiliation, i.expires_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invite is no longer valid';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_ambassador_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_ambassador_invite(text) TO anon, authenticated;
