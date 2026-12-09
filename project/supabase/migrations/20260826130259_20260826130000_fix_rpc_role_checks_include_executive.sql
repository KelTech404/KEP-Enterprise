/*
# Fix RPC Role Checks to Include Executive

1. Modified Functions
- `update_staff_profile` — now allows 'executive' role in addition to 'founder' and 'admin'
- `remove_staff_access` — now allows 'executive' role in addition to 'founder' and 'admin'

2. Why
- The manage-staff edge function allows executive role to create/delete employees,
  but these two RPC functions still only checked for 'founder' and 'admin'.
  This caused "Not authorized" errors when executives tried to update or remove staff.
- Admin users were also seeing "Failed to load employee data" because the
  get_all_staff function was already fixed in a prior migration but these
  helper functions were not updated.

3. Security
- No RLS policy changes — only the internal role checks in SECURITY DEFINER functions.
*/

CREATE OR REPLACE FUNCTION public.update_staff_profile(
  p_user_id uuid,
  p_full_name text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_program_affiliation text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF user_role() NOT IN ('founder', 'admin', 'executive') AND auth.uid() != p_user_id THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE staff_profiles SET
    full_name = COALESCE(p_full_name, full_name),
    phone = COALESCE(p_phone, phone),
    program_affiliation = COALESCE(p_program_affiliation, program_affiliation),
    updated_at = now()
  WHERE user_id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION update_staff_profile FROM anon;
GRANT EXECUTE ON FUNCTION update_staff_profile TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_staff_access(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF user_role() NOT IN ('founder', 'admin', 'executive') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  DELETE FROM staff_program_access WHERE user_id = p_user_id;
  DELETE FROM staff_location_access WHERE user_id = p_user_id;
  DELETE FROM staff_profiles WHERE user_id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION remove_staff_access FROM anon;
GRANT EXECUTE ON FUNCTION remove_staff_access TO authenticated;
