/*
# Fix get_all_staff return type mismatch

## Problem
The `get_all_staff()` SECURITY DEFINER function declares its return
table with `email text`, but `auth.users.email` is `varchar(255)`.
Postgres requires the returned column types to exactly match the
declared return table types, so the function raised:

  ERROR 42804: structure of query does not match function result type
  Returned type character varying(255) does not match expected type text

This caused the Employee Management page to show
"Failed to load employee data" for every caller, including founders.

## Fix
Cast `au.email` to `text` inside the RETURN QUERY so the column type
matches the declared return type. No data is changed; only the function
body is updated.

## Idempotent
The function is replaced with `CREATE OR REPLACE`, so re-running is safe.
*/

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
SET search_path = public
AS $$
DECLARE v_role text;
BEGIN
  SELECT ur.role INTO v_role FROM public.user_roles ur WHERE ur.user_id = auth.uid();
  IF v_role NOT IN ('founder', 'executive', 'admin', 'finance') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    sp.user_id,
    au.email::text,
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
$$;

REVOKE EXECUTE ON FUNCTION public.get_all_staff FROM anon;
GRANT EXECUTE ON FUNCTION public.get_all_staff TO authenticated;