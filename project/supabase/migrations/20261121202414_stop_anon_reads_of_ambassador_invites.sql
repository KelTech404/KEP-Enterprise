/*
# Stop anonymous reads of ambassador invitation tokens

1. Problem
  - `public.ambassador_invites` had a permissive anon SELECT policy plus table-wide
    SELECT privileges, so anyone with the public API key could list every live invite
    token and redeem it to obtain an ambassador account.

2. Changes
  - Drop the policy `anon_select_invite_by_token`.
  - Revoke SELECT on `ambassador_invites` from `anon`.
  - Return `validate_ambassador_invite(text)` to SECURITY DEFINER so the public signup
    screen can still check a token it already holds, without any table access.

3. Security notes
  - The function only ever returns data for an exact token match, so a caller learns
    nothing about invites they do not already hold.
  - EXECUTE stays available to `anon` and `authenticated`: the signup page is public by design.
*/

DROP POLICY IF EXISTS "anon_select_invite_by_token" ON public.ambassador_invites;

REVOKE SELECT ON public.ambassador_invites FROM anon;

CREATE OR REPLACE FUNCTION public.validate_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamp with time zone, is_valid boolean, message text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_invite public.ambassador_invites%ROWTYPE;
BEGIN
  SELECT * INTO v_invite FROM public.ambassador_invites WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::text, NULL::text, NULL::text, NULL::timestamptz, false, 'Invalid invite token'::text;
    RETURN;
  END IF;
  IF v_invite.claimed_at IS NOT NULL THEN
    RETURN QUERY SELECT NULL::text, NULL::text, NULL::text, NULL::timestamptz, false, 'This invite has already been used'::text;
    RETURN;
  END IF;
  IF v_invite.expires_at < now() THEN
    RETURN QUERY SELECT NULL::text, NULL::text, NULL::text, NULL::timestamptz, false, 'This invite link has expired'::text;
    RETURN;
  END IF;
  RETURN QUERY SELECT v_invite.full_name, v_invite.email, v_invite.program_affiliation, v_invite.expires_at, true, 'Valid'::text;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_ambassador_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_ambassador_invite(text) TO anon, authenticated;
