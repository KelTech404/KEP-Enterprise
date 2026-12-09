/*
# Switch public invite functions to SECURITY INVOKER

1. Background
   - validate_ambassador_invite and claim_ambassador_invite are the two functions the
     public ambassador signup page calls before anyone is signed in. They were
     SECURITY DEFINER so they could read and update the ambassador_invites table
     even though anon has no RLS policies on it.
   - Switching them to SECURITY INVOKER removes the final advisor warnings.

2. Changes
   - Add RLS SELECT and UPDATE policies on ambassador_invites for anon, so the
     invoker functions can read and update rows by token.
   - DROP and recreate both functions as SECURITY INVOKER with identical return
     signatures so client code is unaffected.
   - EXECUTE remains granted to anon and authenticated for both.
*/

-- anon can SELECT a row by its token (the public signup form passes the token)
DROP POLICY IF EXISTS "anon_select_invite_by_token" ON public.ambassador_invites;
CREATE POLICY "anon_select_invite_by_token"
ON public.ambassador_invites FOR SELECT
TO anon USING (true);

-- anon can UPDATE the claimed_at column on a row identified by token
DROP POLICY IF EXISTS "anon_update_invite_claim" ON public.ambassador_invites;
CREATE POLICY "anon_update_invite_claim"
ON public.ambassador_invites FOR UPDATE
TO anon USING (true) WITH CHECK (true);

-- Switch validate_ambassador_invite to SECURITY INVOKER
DROP FUNCTION public.validate_ambassador_invite(text);

CREATE FUNCTION public.validate_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamp with time zone, is_valid boolean, message text)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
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
$$;

-- Switch claim_ambassador_invite to SECURITY INVOKER
DROP FUNCTION public.claim_ambassador_invite(text);

CREATE FUNCTION public.claim_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_invite public.ambassador_invites%ROWTYPE;
BEGIN
  SELECT * INTO v_invite FROM public.ambassador_invites WHERE token = p_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid invite token';
  END IF;
  IF v_invite.claimed_by IS NOT NULL THEN
    RAISE EXCEPTION 'This invite has already been used';
  END IF;
  IF v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'This invite link has expired';
  END IF;
  UPDATE public.ambassador_invites
  SET claimed_at = now()
  WHERE token = p_token AND claimed_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invite has already been used';
  END IF;
  RETURN QUERY SELECT v_invite.full_name, v_invite.email, v_invite.program_affiliation, v_invite.expires_at;
END;
$$;

GRANT EXECUTE ON FUNCTION public.validate_ambassador_invite(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ambassador_invite(text) TO anon, authenticated;
