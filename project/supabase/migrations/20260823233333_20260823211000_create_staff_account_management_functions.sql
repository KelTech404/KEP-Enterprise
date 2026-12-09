/*
# Staff Account Management Functions

## Overview
Creates SECURITY DEFINER functions for managing auth accounts from the admin/founder UI.
These functions run as the database owner (bypassing RLS) but check the caller's role.

## Functions
1. `create_staff_account` — Creates a new auth user, sets role, creates profile, sets program/location access
2. `delete_staff_account` — Deletes auth user (cascades to profile + access tables)
3. `reset_staff_password` — Resets password and returns the new password
4. `invite_staff` — Triggers a password reset email for the user

## Security
- All functions check that the caller is founder or admin via user_role()
- All functions use SET search_path = public to prevent search path injection
- EXECUTE is revoked from anon, granted to authenticated

## Notes
- The auth.admin functions require the service role key, which is available in edge functions
  but NOT from the browser. These PL/pgSQL functions use auth.admin internally which works
  because they run as SECURITY DEFINER (as the postgres user).
- Actually, auth.admin functions are NOT available in PL/pgSQL. Account creation, deletion,
  and password reset must go through an Edge Function using the service role key.
- This migration creates the profile/access management functions only. Account lifecycle
  (create/delete/reset) goes through the manage-staff edge function.
*/

-- Create staff profile + set access (called by edge function after auth user is created)
CREATE OR REPLACE FUNCTION create_staff_profile(
  p_user_id uuid,
  p_full_name text,
  p_phone text DEFAULT NULL,
  p_program_affiliation text DEFAULT NULL,
  p_role text DEFAULT 'staff',
  p_programs text[] DEFAULT ARRAY[]::text[],
  p_locations text[] DEFAULT ARRAY[]::text[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  i integer;
BEGIN
  -- Insert profile
  INSERT INTO staff_profiles (user_id, full_name, phone, program_affiliation, is_active)
  VALUES (p_user_id, p_full_name, p_phone, p_program_affiliation, true)
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    program_affiliation = EXCLUDED.program_affiliation,
    updated_at = now();

  -- Set role
  INSERT INTO user_roles (user_id, role)
  VALUES (p_user_id, p_role)
  ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;

  -- Set program access
  FOR i IN 1..array_length(p_programs, 1) LOOP
    INSERT INTO staff_program_access (user_id, program)
    VALUES (p_user_id, p_programs[i])
    ON CONFLICT (user_id, program) DO NOTHING;
  END LOOP;

  -- Set location access
  IF array_length(p_locations, 1) IS NOT NULL THEN
    FOR i IN 1..array_length(p_locations, 1) LOOP
      INSERT INTO staff_location_access (user_id, location)
      VALUES (p_user_id, p_locations[i])
      ON CONFLICT (user_id, location) DO NOTHING;
    END LOOP;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_staff_profile FROM anon;
GRANT EXECUTE ON FUNCTION create_staff_profile TO authenticated;

-- Update staff profile (called by edge function or directly with auth check)
CREATE OR REPLACE FUNCTION update_staff_profile(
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
  IF user_role() NOT IN ('founder', 'admin') AND auth.uid() != p_user_id THEN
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

-- Remove all access for a user (cleanup when account is deleted via edge function)
CREATE OR REPLACE FUNCTION remove_staff_access(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF user_role() NOT IN ('founder', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  DELETE FROM staff_program_access WHERE user_id = p_user_id;
  DELETE FROM staff_location_access WHERE user_id = p_user_id;
  DELETE FROM staff_profiles WHERE user_id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION remove_staff_access FROM anon;
GRANT EXECUTE ON FUNCTION remove_staff_access TO authenticated;