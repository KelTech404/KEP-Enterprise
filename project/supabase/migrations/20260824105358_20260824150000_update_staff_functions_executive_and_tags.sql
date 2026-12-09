/*
# Update Staff Management Functions for Executive Role and On-the-Go Tags

## Purpose
1. Adds 'executive' role to all authorization checks in staff management functions.
2. Updates get_all_staff to return on_the_go_tag and admin_tag columns.
3. Adds new function set_employee_tag to toggle on_the_go_tag and admin_tag.
4. set_employee_tag authorization: founder, executive, admin, or coordinator with admin_tag=true.
*/

-- ──────────────────────────────────────────────────────────
-- 1. Drop and recreate get_all_staff with new columns + executive role
-- ──────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.get_all_staff();

CREATE OR REPLACE FUNCTION public.get_all_staff()
RETURNS TABLE(
  user_id uuid,
  email text,
  full_name text,
  phone text,
  role text,
  program_affiliation text,
  is_active boolean,
  programs text[],
  locations text[],
  created_at timestamptz,
  on_the_go_tag boolean,
  admin_tag boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    sp.user_id,
    au.email,
    sp.full_name,
    sp.phone,
    ur.role,
    sp.program_affiliation,
    sp.is_active,
    public.user_program_access(sp.user_id),
    public.user_location_access(sp.user_id),
    sp.created_at,
    sp.on_the_go_tag,
    sp.admin_tag
  FROM public.staff_profiles sp
  JOIN auth.users au ON au.id = sp.user_id
  LEFT JOIN public.user_roles ur ON ur.user_id = sp.user_id;
END;
$function$;

-- ──────────────────────────────────────────────────────────
-- 2. Update set_program_access: add executive role
-- ──────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_program_access(p_user_id uuid, p_program text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_granted THEN
    INSERT INTO public.staff_program_access (user_id, program) VALUES (p_user_id, p_program)
    ON CONFLICT (user_id, program) DO NOTHING;
  ELSE
    DELETE FROM public.staff_program_access WHERE user_id = p_user_id AND program = p_program;
  END IF;
END;
$function$;

-- ──────────────────────────────────────────────────────────
-- 3. Update set_location_access: add executive role
-- ──────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_location_access(p_user_id uuid, p_location text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_granted THEN
    INSERT INTO public.staff_location_access (user_id, location) VALUES (p_user_id, p_location)
    ON CONFLICT (user_id, location) DO NOTHING;
  ELSE
    DELETE FROM public.staff_location_access WHERE user_id = p_user_id AND location = p_location;
  END IF;
END;
$function$;

-- ──────────────────────────────────────────────────────────
-- 4. Update toggle_staff_status: add executive role
-- ──────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.toggle_staff_status(p_user_id uuid, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.staff_profiles SET is_active = p_active, updated_at = now()
  WHERE user_id = p_user_id;
END;
$function$;

-- ──────────────────────────────────────────────────────────
-- 5. New: set_employee_tag — toggle on_the_go_tag or admin_tag
-- Authorization: founder, executive, admin (full access)
--   or coordinator with admin_tag=true (scoped to own locations, cannot toggle admin_tag)
-- ──────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_employee_tag(
  p_user_id uuid,
  p_tag text,
  p_value boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role text;
  v_caller_admin_tag boolean;
  v_caller_locations text[];
  v_target_locations text[];
BEGIN
  IF p_tag NOT IN ('on_the_go_tag', 'admin_tag') THEN
    RAISE EXCEPTION 'Invalid tag name. Must be on_the_go_tag or admin_tag.';
  END IF;

  SELECT ur.role, sp.admin_tag
  INTO v_role, v_caller_admin_tag
  FROM public.user_roles ur
  LEFT JOIN public.staff_profiles sp ON sp.user_id = ur.user_id
  WHERE ur.user_id = auth.uid();

  IF v_role IN ('founder', 'executive', 'admin') THEN
    NULL;
  ELSIF v_role = 'coordinator' AND v_caller_admin_tag = true THEN
    SELECT array_agg(sla.location) INTO v_caller_locations
    FROM public.staff_location_access sla WHERE sla.user_id = auth.uid();
    SELECT array_agg(sla.location) INTO v_target_locations
    FROM public.staff_location_access sla WHERE sla.user_id = p_user_id;

    IF v_caller_locations IS NULL OR v_target_locations IS NULL OR NOT EXISTS (
      SELECT 1 FROM unnest(v_caller_locations) AS cl
      INTERSECT
      SELECT 1 FROM unnest(v_target_locations) AS tl
    ) THEN
      RAISE EXCEPTION 'Not authorized: target employee is not within your location scope.';
    END IF;

    IF p_tag = 'admin_tag' THEN
      RAISE EXCEPTION 'Coordinators cannot modify admin_tag.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_tag = 'on_the_go_tag' THEN
    UPDATE public.staff_profiles SET on_the_go_tag = p_value, updated_at = now()
    WHERE user_id = p_user_id;
  ELSIF p_tag = 'admin_tag' THEN
    UPDATE public.staff_profiles SET admin_tag = p_value, updated_at = now()
    WHERE user_id = p_user_id;
  END IF;
END;
$function$;
