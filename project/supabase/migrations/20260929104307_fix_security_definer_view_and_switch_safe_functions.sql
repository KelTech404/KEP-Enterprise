/*
# Fix SECURITY DEFINER view and switch safe functions to SECURITY INVOKER

1. View `ambassador_names`
   - Was SECURITY DEFINER, bypassing RLS to expose ambassador names and churches.
   - Recreated with security_invoker = true so the caller's own permissions apply.
   - The public submission form (anon) needs to read ambassador names, so anon gets
     column-level SELECT (id, ambassador_name, church) only, plus a row-level SELECT
     policy. Sensitive columns (phone, email, pastor, ward) remain revoked from anon.

2. Functions switched to SECURITY INVOKER (RLS already enforces the same access):
   - user_role()              — reads own row from user_roles (RLS: auth.uid = user_id)
   - is_admin_or_founder()    — calls user_role()
   - user_program_access()    — reads staff_program_access (RLS: own or admin)
   - user_location_access()   — reads staff_location_access (RLS: own or admin)
   - generate_guest_participant_id() — only uses a sequence
   - set_guest_participant_id()       — trigger function, modifies NEW only
   - create_ambassador_invite()  — INSERT on ambassador_invites (RLS: role check)
   - create_program_setup()      — INSERT on program_catalog (RLS: role check)
   - create_project_setup()      — INSERT on program_projects (RLS: role check)
   - create_kcsv_location_setup() — INSERT on kcsv_locations (RLS: role check)

3. Functions that MUST remain SECURITY DEFINER (need elevated table access):
   - get_all_staff, toggle_staff_status, set_program_access, set_location_access,
     set_employee_tag, update_staff_profile, remove_staff_access — need
     INSERT/UPDATE/DELETE on tables with no corresponding RLS policies.
   - ambassador_owns_contact — reads ambassador_contacts (RLS blocks ambassadors).
   - validate_ambassador_invite, claim_ambassador_invite — read/update
     ambassador_invites (RLS blocks anon, but public invite flow needs access).
   These all have internal role checks and EXECUTE is limited to authenticated.
*/

-- ── 1. Fix the view ──

DROP VIEW IF EXISTS public.ambassador_names;

-- Allow anon to read only the public columns through the view
GRANT SELECT (id, ambassador_name, church) ON public.ambassador_contacts TO anon;

-- RLS policy allowing anon to read rows (column-level GRANT restricts what they see)
DROP POLICY IF EXISTS "anon_read_ambassador_names_only" ON public.ambassador_contacts;
CREATE POLICY "anon_read_ambassador_names_only"
ON public.ambassador_contacts FOR SELECT
TO anon USING (true);

CREATE VIEW public.ambassador_names
WITH (security_invoker = true) AS
  SELECT id, ambassador_name, church
  FROM public.ambassador_contacts
  ORDER BY ambassador_name;

GRANT SELECT ON public.ambassador_names TO anon, authenticated;

-- ── 2. Switch safe functions to SECURITY INVOKER ──

CREATE OR REPLACE FUNCTION public.user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_founder()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT public.user_role() IN ('founder', 'admin');
$$;

CREATE OR REPLACE FUNCTION public.user_program_access(p_user_id uuid DEFAULT auth.uid())
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(program), ARRAY[]::text[])
  FROM public.staff_program_access
  WHERE user_id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.user_location_access(p_user_id uuid DEFAULT auth.uid())
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(location), ARRAY[]::text[])
  FROM public.staff_location_access
  WHERE user_id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.generate_guest_participant_id()
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  next_val bigint;
BEGIN
  next_val := nextval('guest_participant_id_seq');
  RETURN 'GP-' || lpad(next_val::text, 5, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.set_guest_participant_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.participant_type = 'guest' AND NEW.guest_participant_id IS NULL THEN
    NEW.guest_participant_id := public.generate_guest_participant_id();
  END IF;
  RETURN NEW;
END;
$$;

-- create_ambassador_invite: must DROP first because return type changes
DROP FUNCTION IF EXISTS public.create_ambassador_invite(text, text, text, integer);

CREATE FUNCTION public.create_ambassador_invite(
  p_full_name text, p_email text DEFAULT NULL, p_program_affiliation text DEFAULT NULL, p_expiry_days integer DEFAULT 7
)
RETURNS TABLE(token text, expires_at timestamp with time zone, full_name text, email text, program_affiliation text)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_token text;
  v_role text;
  v_expires_at timestamptz;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'admin', 'coordinator', 'finance') THEN
    RAISE EXCEPTION 'Not authorized to create ambassador invites';
  END IF;
  IF p_expiry_days < 1 OR p_expiry_days > 30 THEN
    RAISE EXCEPTION 'Expiry must be between 1 and 30 days';
  END IF;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires_at := now() + (p_expiry_days || ' days')::interval;
  INSERT INTO public.ambassador_invites (token, full_name, email, program_affiliation, created_by, expires_at)
  VALUES (v_token, p_full_name, p_email, p_program_affiliation, auth.uid(), v_expires_at);
  RETURN QUERY SELECT v_token, v_expires_at, p_full_name, p_email, p_program_affiliation;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_program_setup(
  p_slug text, p_name text, p_short_name text, p_description text DEFAULT NULL
)
RETURNS public.program_catalog
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE result public.program_catalog;
BEGIN
  IF public.user_role() NOT IN ('founder', 'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid slug'; END IF;
  INSERT INTO public.program_catalog (slug, name, short_name, description, program_type, created_by)
  VALUES (p_slug, p_name, p_short_name, p_description, 'program', auth.uid())
  RETURNING * INTO result;
  INSERT INTO public.program_setup_requests (request_type, request_data, created_by)
  VALUES ('program', jsonb_build_object('slug', p_slug, 'name', p_name, 'short_name', p_short_name), auth.uid());
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_project_setup(
  p_program_slug text, p_slug text, p_name text, p_description text DEFAULT NULL
)
RETURNS public.program_projects
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE result public.program_projects;
BEGIN
  IF public.user_role() NOT IN ('founder', 'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.program_catalog WHERE slug = p_program_slug AND status <> 'inactive') THEN RAISE EXCEPTION 'Program not found'; END IF;
  IF p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid slug'; END IF;
  INSERT INTO public.program_projects (program_slug, slug, name, description, created_by)
  VALUES (p_program_slug, p_slug, p_name, p_description, auth.uid())
  RETURNING * INTO result;
  INSERT INTO public.program_setup_requests (request_type, request_data, created_by)
  VALUES ('project', jsonb_build_object('program_slug', p_program_slug, 'slug', p_slug, 'name', p_name), auth.uid());
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_kcsv_location_setup(
  p_slug text, p_name text, p_abbreviation text, p_description text DEFAULT NULL
)
RETURNS public.kcsv_locations
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE result public.kcsv_locations;
BEGIN
  IF public.user_role() NOT IN ('founder', 'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_slug !~ '^kcsv-[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid KCSV location slug'; END IF;
  INSERT INTO public.kcsv_locations (slug, name, abbreviation, description, created_by)
  VALUES (p_slug, p_name, p_abbreviation, p_description, auth.uid())
  RETURNING * INTO result;
  INSERT INTO public.program_setup_requests (request_type, request_data, created_by)
  VALUES ('kcsv_location', jsonb_build_object('slug', p_slug, 'name', p_name, 'abbreviation', p_abbreviation), auth.uid());
  RETURN result;
END;
$$;

-- Re-grant EXECUTE to the same roles as before
GRANT EXECUTE ON FUNCTION public.user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_founder() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_program_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_location_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_guest_participant_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_guest_participant_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_ambassador_invite(text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_program_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_project_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_kcsv_location_setup(text, text, text, text) TO authenticated;
