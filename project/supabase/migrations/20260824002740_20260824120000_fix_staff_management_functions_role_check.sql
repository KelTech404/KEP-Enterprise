-- Fix get_all_staff: inline the role check instead of calling user_role() (which can return NULL inside nested SECURITY DEFINER context)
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
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'admin') THEN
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
    sp.created_at
  FROM public.staff_profiles sp
  JOIN auth.users au ON au.id = sp.user_id
  LEFT JOIN public.user_roles ur ON ur.user_id = sp.user_id;
END;
$$;

-- Fix toggle_staff_status: same pattern
CREATE OR REPLACE FUNCTION public.toggle_staff_status(p_user_id uuid, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE public.staff_profiles SET is_active = p_active, updated_at = now() WHERE user_id = p_user_id;
END;
$$;

-- Fix set_program_access: same pattern
CREATE OR REPLACE FUNCTION public.set_program_access(p_user_id uuid, p_program text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_granted THEN
    INSERT INTO public.staff_program_access (user_id, program) VALUES (p_user_id, p_program)
    ON CONFLICT (user_id, program) DO NOTHING;
  ELSE
    DELETE FROM public.staff_program_access WHERE user_id = p_user_id AND program = p_program;
  END IF;
END;
$$;

-- Fix set_location_access: same pattern
CREATE OR REPLACE FUNCTION public.set_location_access(p_user_id uuid, p_location text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_granted THEN
    INSERT INTO public.staff_location_access (user_id, location) VALUES (p_user_id, p_location)
    ON CONFLICT (user_id, location) DO NOTHING;
  ELSE
    DELETE FROM public.staff_location_access WHERE user_id = p_user_id AND location = p_location;
  END IF;
END;
$$;

-- Also fix user_role() to be more robust
CREATE OR REPLACE FUNCTION public.user_role()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION public.get_all_staff FROM anon;
REVOKE EXECUTE ON FUNCTION public.toggle_staff_status FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_program_access FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_location_access FROM anon;
GRANT EXECUTE ON FUNCTION public.get_all_staff TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_staff_status TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_program_access TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_location_access TO authenticated;
