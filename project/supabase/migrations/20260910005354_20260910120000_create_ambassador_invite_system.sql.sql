/*
# Ambassador Invite System + Lock Down Public Access

## 1. ambassador_invites table
  - Stores time-limited invite tokens for ambassador signup
  - Tokens are opaque, single-use, expire after 7 days
  - claimed_by/claimed_at track atomic claiming

## 2. SECURITY DEFINER functions
  - create_ambassador_invite: callable by founder/admin/coordinator/finance
  - claim_ambassador_invite: atomic single-use, checks expiry, returns invite details

## 3. Remove public (anon) access
  - Drop anon INSERT policy on aip_monthly_reports
  - Revoke anon SELECT on ambassador_names view
  - Re-grant SELECT on ambassador_names to authenticated only

## 4. RLS on ambassador_invites
  - Only founder/admin/coordinator/finance can read invites
  - Only founder/admin/coordinator/finance can create invites
  - Claiming is done via SECURITY DEFINER function (bypasses RLS)
*/

-- ── 1. Create ambassador_invites table ──
CREATE TABLE IF NOT EXISTS ambassador_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  full_name text NOT NULL,
  email text,
  program_affiliation text,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  claimed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  claimed_at timestamptz
);

-- Index for fast token lookups
CREATE INDEX IF NOT EXISTS idx_ambassador_invites_token ON ambassador_invites(token);
CREATE INDEX IF NOT EXISTS idx_ambassador_invites_expires_at ON ambassador_invites(expires_at);

-- Enable RLS
ALTER TABLE ambassador_invites ENABLE ROW LEVEL SECURITY;

-- Only founder/admin/coordinator/finance can read invites
CREATE POLICY "select_invites_authorized" ON ambassador_invites
  FOR SELECT TO authenticated
  USING (user_role() IN ('founder', 'admin', 'coordinator', 'finance'));

-- Only founder/admin/coordinator/finance can create invites
CREATE POLICY "insert_invites_authorized" ON ambassador_invites
  FOR INSERT TO authenticated
  WITH CHECK (user_role() IN ('founder', 'admin', 'coordinator', 'finance'));

-- No UPDATE or DELETE policies — invites are immutable from the client.
-- Claiming happens via SECURITY DEFINER function.

-- ── 2. SECURITY DEFINER: create_ambassador_invite ──
-- Generates a cryptographically random token and inserts a new invite row.
-- Callable by founder/admin/coordinator/finance.
CREATE OR REPLACE FUNCTION create_ambassador_invite(
  p_full_name text,
  p_email text DEFAULT NULL,
  p_program_affiliation text DEFAULT NULL,
  p_expiry_days int DEFAULT 7
)
RETURNS TABLE(token text, expires_at timestamptz, full_name text, email text, program_affiliation text)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_token text;
  v_role text;
  v_expires_at timestamptz;
BEGIN
  SELECT ur.role INTO v_role FROM user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'admin', 'coordinator', 'finance') THEN
    RAISE EXCEPTION 'Not authorized to create ambassador invites';
  END IF;

  IF p_expiry_days < 1 OR p_expiry_days > 30 THEN
    RAISE EXCEPTION 'Expiry must be between 1 and 30 days';
  END IF;

  -- Generate a random token using gen_random_uuid (cryptographically random)
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires_at := now() + (p_expiry_days || ' days')::interval;

  INSERT INTO ambassador_invites (token, full_name, email, program_affiliation, created_by, expires_at)
  VALUES (v_token, p_full_name, p_email, p_program_affiliation, auth.uid(), v_expires_at);

  RETURN QUERY SELECT v_token, v_expires_at, p_full_name, p_email, p_program_affiliation;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_ambassador_invite(text, text, text, int) FROM anon;
GRANT EXECUTE ON FUNCTION create_ambassador_invite(text, text, text, int) TO authenticated;

-- ── 3. SECURITY DEFINER: claim_ambassador_invite ──
-- Atomically claims an invite token. Checks expiry and not-already-claimed.
-- Returns the invite details so the frontend can pre-fill the signup form.
-- Does NOT create the auth account — the edge function does that after signup.
CREATE OR REPLACE FUNCTION claim_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_invite ambassador_invites%ROWTYPE;
BEGIN
  -- Look up the invite by token
  SELECT * INTO v_invite FROM ambassador_invites WHERE token = p_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid invite token';
  END IF;

  IF v_invite.claimed_by IS NOT NULL THEN
    RAISE EXCEPTION 'This invite has already been used';
  END IF;

  IF v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'This invite link has expired';
  END IF;

  -- Atomically claim it — set claimed_by to the current user if authenticated,
  -- or just mark it as claimed with a timestamp to prevent reuse.
  -- The actual user_id will be set by the edge function after account creation.
  UPDATE ambassador_invites
  SET claimed_at = now()
  WHERE token = p_token AND claimed_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invite has already been used';
  END IF;

  RETURN QUERY SELECT v_invite.full_name, v_invite.email, v_invite.program_affiliation, v_invite.expires_at;
END;
$$;

REVOKE EXECUTE ON FUNCTION claim_ambassador_invite(text) FROM anon;
GRANT EXECUTE ON FUNCTION claim_ambassador_invite(text) TO authenticated;

-- ── 4. SECURITY DEFINER: validate_ambassador_invite ──
-- Public (anon) function — validates a token WITHOUT claiming it.
-- Used on the signup page to show the user the invite details before they fill out the form.
CREATE OR REPLACE FUNCTION validate_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamptz, is_valid boolean, message text)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_invite ambassador_invites%ROWTYPE;
BEGIN
  SELECT * INTO v_invite FROM ambassador_invites WHERE token = p_token;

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

-- validate_ambassador_invite is callable by anon (public signup page needs it)
GRANT EXECUTE ON FUNCTION validate_ambassador_invite(text) TO anon, authenticated;

-- ── 5. SECURITY DEFINER: complete_ambassador_signup ──
-- Called by the edge function after creating the auth user.
-- Marks the invite as claimed by the new user and creates the staff profile + role.
CREATE OR REPLACE FUNCTION complete_ambassador_signup(
  p_token text,
  p_user_id uuid,
  p_full_name text,
  p_phone text DEFAULT NULL,
  p_program_affiliation text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_invite ambassador_invites%ROWTYPE;
BEGIN
  -- This function is called by the edge function with the service role key,
  -- so auth.uid() will be NULL. We rely on the service role to call it.

  SELECT * INTO v_invite FROM ambassador_invites WHERE token = p_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid invite token';
  END IF;

  IF v_invite.claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invite has already been used';
  END IF;

  IF v_invite.expires_at < now() THEN
    RAISE EXCEPTION 'This invite link has expired';
  END IF;

  -- Mark as claimed by the new user
  UPDATE ambassador_invites
  SET claimed_by = p_user_id, claimed_at = now()
  WHERE token = p_token AND claimed_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invite has already been used';
  END IF;

  -- Create staff profile with ambassador role
  PERFORM create_staff_profile(
    p_user_id,
    p_full_name,
    p_phone,
    p_program_affiliation,
    'ambassador',
    CASE WHEN p_program_affiliation IS NOT NULL AND p_program_affiliation != 'all'
      THEN ARRAY[p_program_affiliation] ELSE ARRAY[]::text[] END,
    ARRAY[]::text[]
  );
END;
$$;

-- complete_ambassador_signup is only called by the edge function (service role)
REVOKE EXECUTE ON FUNCTION complete_ambassador_signup(text, uuid, text, text, text) FROM anon, authenticated;

-- ── 6. Remove public (anon) access from aip_monthly_reports ──
DROP POLICY IF EXISTS "anon_can_insert_aip_reports" ON aip_monthly_reports;

-- ── 7. Lock down ambassador_names view to authenticated only ──
REVOKE SELECT ON ambassador_names FROM anon;
GRANT SELECT ON ambassador_names TO authenticated;