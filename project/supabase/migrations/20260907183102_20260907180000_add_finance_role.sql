/*
# Add Finance Role to RBAC System

## Purpose
Adds a new "finance" role for the person who handles the budget, collects receipts,
reconciles finances, and manages staff data and submissions.

## Changes

### 1. user_roles table
- Expands the CHECK constraint on `user_roles.role` to include 'finance'.

### 2. demo_credentials table
- Expands the CHECK constraint on `demo_credentials.role` to include 'finance'.

### 3. RLS Policies Updated
- `staff_profiles` SELECT: finance role can read all profiles
- `staff_program_access` SELECT: finance role can read all access rows
- `staff_location_access` SELECT: finance role can read all access rows
- `program_budgets` SELECT: finance role can read budgets
- `program_activities` SELECT: finance role can read all activities

### 4. get_all_staff function
- Updated to allow 'finance' role to call it

### 5. set_program_access, set_location_access, toggle_staff_status functions
- Updated to allow 'finance' role

### 6. set_employee_tag function
- Updated to allow 'finance' role to toggle on_the_go_tag (but NOT admin_tag)

## Security
- Finance role gets read access to staff profiles, program access, budgets, and activities.
- Finance role can manage staff (toggle active, set program/location access, toggle on_the_go_tag).
- Finance role CANNOT toggle admin_tag (restricted to founder/executive/admin).
- Finance role CANNOT create/delete employee accounts (still restricted to founder/executive/admin via edge function).
- No new tables or columns. No data loss.
*/

-- 1. Expand user_roles CHECK constraint
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check
  CHECK (role IN ('founder', 'executive', 'admin', 'coordinator', 'staff', 'ambassador', 'finance'));

-- 2. Expand demo_credentials CHECK constraint
ALTER TABLE demo_credentials DROP CONSTRAINT IF EXISTS demo_credentials_role_check;
ALTER TABLE demo_credentials ADD CONSTRAINT demo_credentials_role_check
  CHECK (role IN ('founder', 'executive', 'admin', 'coordinator', 'staff', 'ambassador', 'finance'));

-- 3. Update staff_profiles SELECT policy to include finance
DROP POLICY IF EXISTS "staff_read_own_or_admin" ON staff_profiles;
CREATE POLICY "staff_read_own_or_admin"
ON staff_profiles FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR user_role() IN ('founder', 'admin', 'executive', 'finance')
);

-- 4. Update staff_program_access SELECT policy to include finance
DROP POLICY IF EXISTS "spa_read_own_or_admin" ON staff_program_access;
CREATE POLICY "spa_read_own_or_admin"
ON staff_program_access FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR user_role() IN ('founder', 'admin', 'executive', 'finance')
);

-- 5. Update staff_location_access SELECT policy to include finance
DROP POLICY IF EXISTS "sla_read_own_or_admin" ON staff_location_access;
CREATE POLICY "sla_read_own_or_admin"
ON staff_location_access FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR user_role() IN ('founder', 'admin', 'executive', 'finance')
);

-- 6. Update program_budgets SELECT policy to include finance
DROP POLICY IF EXISTS "pb_select_admin_only" ON program_budgets;
CREATE POLICY "pb_select_admin_only"
ON program_budgets FOR SELECT
TO authenticated
USING (
  user_role() IN ('founder', 'admin', 'executive', 'finance')
);

-- 7. Update program_activities SELECT policy to include finance
DROP POLICY IF EXISTS "pa_select_with_access" ON program_activities;
CREATE POLICY "pa_select_with_access"
ON program_activities FOR SELECT
TO authenticated
USING (
  user_role() IN ('founder', 'admin', 'finance')
  OR EXISTS (
    SELECT 1 FROM staff_program_access
    WHERE staff_program_access.user_id = auth.uid()
    AND staff_program_access.program = program_activities.program
  )
);

-- 8. Update get_all_staff to allow finance role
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
  IF v_role NOT IN ('founder', 'executive', 'admin', 'finance') THEN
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

-- 9. Update set_program_access to allow finance role
CREATE OR REPLACE FUNCTION public.set_program_access(p_user_id uuid, p_program text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin', 'finance') THEN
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

-- 10. Update set_location_access to allow finance role
CREATE OR REPLACE FUNCTION public.set_location_access(p_user_id uuid, p_location text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin', 'finance') THEN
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

-- 11. Update toggle_staff_status to allow finance role
CREATE OR REPLACE FUNCTION public.toggle_staff_status(p_user_id uuid, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin', 'finance') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.staff_profiles SET is_active = p_active, updated_at = now()
  WHERE user_id = p_user_id;
END;
$function$;

-- 12. Update set_employee_tag to allow finance role (but NOT admin_tag)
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
  ELSIF v_role = 'finance' THEN
    IF p_tag = 'admin_tag' THEN
      RAISE EXCEPTION 'Finance role cannot modify admin_tag.';
    END IF;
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

-- Re-grant execute on updated functions
REVOKE EXECUTE ON FUNCTION public.get_all_staff() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_all_staff() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.set_program_access(uuid, text, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_program_access(uuid, text, boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.set_location_access(uuid, text, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_location_access(uuid, text, boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.toggle_staff_status(uuid, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.toggle_staff_status(uuid, boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.set_employee_tag(uuid, text, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_employee_tag(uuid, text, boolean) TO authenticated;
