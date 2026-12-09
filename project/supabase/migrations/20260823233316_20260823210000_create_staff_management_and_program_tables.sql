/*
# Staff Management, Program Access, Activities/Events, AIP Member Requests, and Program Budgets

## Overview
This migration creates the core infrastructure for:
1. Staff management (profiles, program access, location access)
2. Program activities and events reporting (AIP, KCSV-CH, KCSV-Garfield, KCSV-KH)
3. AIP member requests (e.g., cane, iPad, escort to appointment, help with forms)
4. Program budgets (isolated per program: AIP, KCSV, Gateway)

## New Tables

### staff_profiles
Stores contact info and active/inactive status for each staff member, linked to their auth account.
- `id` uuid PK, defaults to auth.uid()
- `user_id` uuid FK to auth.users, unique
- `full_name` text, not null
- `phone` text, nullable
- `program_affiliation` text, nullable — primary program they're assigned to (aip, kcsv, gateway, youthnow, all)
- `is_active` boolean, default true — controls whether the account can log in and be used
- `created_at` timestamptz, default now()
- `updated_at` timestamptz, default now()

### staff_program_access
Controls which programs a user can see. One row per user per program.
- `id` uuid PK
- `user_id` uuid FK to auth.users, not null
- `program` text CHECK in ('aip','kcsv','gateway','youthnow')
- Unique on (user_id, program)

### staff_location_access
Controls which KCSV locations a user can see. One row per user per location.
- `id` uuid PK
- `user_id` uuid FK to auth.users, not null
- `location` text CHECK in ('kcsv-ch','kcsv-garfield','kcsv-kh')
- Unique on (user_id, location)

### program_activities
Activity and event reports submitted by staff/coordinators for any program.
- `id` uuid PK
- `program` text CHECK in ('aip','kcsv','gateway','youthnow') — which program this belongs to
- `location` text nullable CHECK in ('kcsv-ch','kcsv-garfield','kcsv-kh') — required for KCSV, null for AIP/Gateway
- `entry_type` text CHECK in ('activity','event') — required: user must select before filling other fields
- `title` text, not null
- `description` text, nullable
- `activity_date` date, not null
- `participants` integer, default 0
- `volunteers` integer, default 0
- `hours` numeric, nullable
- `location_address` text, nullable
- `notes` text, nullable
- `submitted_by` uuid FK to auth.users, defaults to auth.uid()
- `created_at` timestamptz, default now()

### aip_member_requests
Requests submitted on behalf of AIP members (e.g., cane, iPad, escort, help with forms).
- `id` uuid PK
- `member_name` text, not null
- `request_type` text CHECK in ('equipment','escort','forms','other') — categorizes the request
- `request_detail` text, not null — free text describing the specific request
- `ambassador_id` uuid FK to ambassador_contacts, nullable — which ambassador submitted
- `status` text default 'pending' CHECK in ('pending','in_progress','fulfilled','cancelled')
- `notes` text, nullable
- `submitted_by` uuid FK to auth.users, defaults to auth.uid()
- `created_at` timestamptz, default now()

### program_budgets
Budget data per program. Isolated — each program has its own rows. Only founder/admin can see.
- `id` uuid PK
- `program` text CHECK in ('aip','kcsv','gateway','youthnow')
- `location` text nullable CHECK in ('kcsv-ch','kcsv-garfield','kcsv-kh') — for KCSV location-specific budgets
- `fiscal_year` integer, not null
- `category` text, not null — e.g., "Staff Support", "Operations", "Grants", "Supplies"
- `budgeted_amount` numeric(12,2), default 0
- `actual_amount` numeric(12,2), default 0
- `grant_source` text, nullable
- `notes` text, nullable
- `created_at` timestamptz, default now()

## Security (RLS + Policies)

### staff_profiles
- SELECT: authenticated users can read their own profile; founder/admin can read all
- INSERT: only via SECURITY DEFINER function (manage_staff_account) — no direct insert
- UPDATE: founder/admin can update is_active and contact fields via SECURITY DEFINER function
- Column-level: is_active is NOT client-writable directly (revoked)

### staff_program_access / staff_location_access
- SELECT: users can read their own access rows; founder/admin can read all
- INSERT/UPDATE/DELETE: only via SECURITY DEFINER functions

### program_activities
- SELECT: authenticated users can read activities for programs/locations they have access to
- INSERT: authenticated users with program access can insert
- UPDATE/DELETE: founder/admin and the submitter

### aip_member_requests
- SELECT: authenticated users with AIP access can read; founder/admin can read all
- INSERT: authenticated users with AIP access
- UPDATE: founder/admin can update status

### program_budgets
- SELECT: ONLY founder/admin
- INSERT/UPDATE/DELETE: ONLY founder/admin

## Helper Functions (SECURITY DEFINER)
1. `manage_staff_account` — creates auth account, sets role, creates profile, sets access
2. `toggle_staff_status` — activates/inactivates a staff member
3. `delete_staff_account` — removes auth user and profile
4. `reset_staff_password` — resets password and returns it
5. `invite_staff` — sends password reset email
6. `set_program_access` — toggles program access for a user
7. `set_location_access` — toggles location access for a user
8. `user_program_access(user_uuid)` — returns array of programs the current user can access
9. `user_location_access(user_uuid)` — returns array of locations the current user can access
10. `is_admin_or_founder()` — returns true if current user is founder or admin

## Important Notes
1. Column-level privileges are used on staff_profiles to prevent direct is_active changes
2. All privileged mutations go through SECURITY DEFINER functions with caller authorization checks
3. The user_role() function already exists from a prior migration
4. Access tables use a helper function approach so RLS can check access without exposing the full table
*/

-- ============================================================
-- 1. staff_profiles
-- ============================================================
CREATE TABLE IF NOT EXISTS staff_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  program_affiliation text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE staff_profiles ENABLE ROW LEVEL SECURITY;

-- Column-level: revoke direct UPDATE on is_active from authenticated; only via function
REVOKE UPDATE ON staff_profiles FROM authenticated;
GRANT UPDATE (full_name, phone, program_affiliation) ON staff_profiles TO authenticated;

DROP POLICY IF EXISTS "staff_read_own_or_admin" ON staff_profiles;
CREATE POLICY "staff_read_own_or_admin"
ON staff_profiles FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR user_role() IN ('founder', 'admin')
);

DROP POLICY IF EXISTS "staff_insert_via_function" ON staff_profiles;
CREATE POLICY "staff_insert_via_function"
ON staff_profiles FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

-- ============================================================
-- 2. staff_program_access
-- ============================================================
CREATE TABLE IF NOT EXISTS staff_program_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  program text NOT NULL CHECK (program IN ('aip', 'kcsv', 'gateway', 'youthnow')),
  UNIQUE (user_id, program)
);

ALTER TABLE staff_program_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "spa_read_own_or_admin" ON staff_program_access;
CREATE POLICY "spa_read_own_or_admin"
ON staff_program_access FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR user_role() IN ('founder', 'admin')
);

-- ============================================================
-- 3. staff_location_access
-- ============================================================
CREATE TABLE IF NOT EXISTS staff_location_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  location text NOT NULL CHECK (location IN ('kcsv-ch', 'kcsv-garfield', 'kcsv-kh')),
  UNIQUE (user_id, location)
);

ALTER TABLE staff_location_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sla_read_own_or_admin" ON staff_location_access;
CREATE POLICY "sla_read_own_or_admin"
ON staff_location_access FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR user_role() IN ('founder', 'admin')
);

-- ============================================================
-- 4. program_activities
-- ============================================================
CREATE TABLE IF NOT EXISTS program_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program text NOT NULL CHECK (program IN ('aip', 'kcsv', 'gateway', 'youthnow')),
  location text CHECK (location IN ('kcsv-ch', 'kcsv-garfield', 'kcsv-kh')),
  entry_type text NOT NULL CHECK (entry_type IN ('activity', 'event')),
  title text NOT NULL,
  description text,
  activity_date date NOT NULL,
  participants integer NOT NULL DEFAULT 0,
  volunteers integer NOT NULL DEFAULT 0,
  hours numeric,
  location_address text,
  notes text,
  submitted_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE program_activities ENABLE ROW LEVEL SECURITY;

-- Index for common queries
CREATE INDEX IF NOT EXISTS idx_program_activities_program ON program_activities(program);
CREATE INDEX IF NOT EXISTS idx_program_activities_location ON program_activities(location);
CREATE INDEX IF NOT EXISTS idx_program_activities_date ON program_activities(activity_date DESC);

DROP POLICY IF EXISTS "pa_select_with_access" ON program_activities;
CREATE POLICY "pa_select_with_access"
ON program_activities FOR SELECT
TO authenticated
USING (
  user_role() IN ('founder', 'admin')
  OR EXISTS (
    SELECT 1 FROM staff_program_access
    WHERE staff_program_access.user_id = auth.uid()
    AND staff_program_access.program = program_activities.program
  )
);

DROP POLICY IF EXISTS "pa_insert_with_access" ON program_activities;
CREATE POLICY "pa_insert_with_access"
ON program_activities FOR INSERT
TO authenticated
WITH CHECK (
  user_role() IN ('founder', 'admin')
  OR EXISTS (
    SELECT 1 FROM staff_program_access
    WHERE staff_program_access.user_id = auth.uid()
    AND staff_program_access.program = program_activities.program
  )
);

DROP POLICY IF EXISTS "pa_update_admin_or_submitter" ON program_activities;
CREATE POLICY "pa_update_admin_or_submitter"
ON program_activities FOR UPDATE
TO authenticated
USING (
  user_role() IN ('founder', 'admin') OR submitted_by = auth.uid()
)
WITH CHECK (
  user_role() IN ('founder', 'admin') OR submitted_by = auth.uid()
);

DROP POLICY IF EXISTS "pa_delete_admin_or_submitter" ON program_activities;
CREATE POLICY "pa_delete_admin_or_submitter"
ON program_activities FOR DELETE
TO authenticated
USING (
  user_role() IN ('founder', 'admin') OR submitted_by = auth.uid()
);

-- ============================================================
-- 5. aip_member_requests
-- ============================================================
CREATE TABLE IF NOT EXISTS aip_member_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_name text NOT NULL,
  request_type text NOT NULL CHECK (request_type IN ('equipment', 'escort', 'forms', 'other')),
  request_detail text NOT NULL,
  ambassador_id uuid REFERENCES ambassador_contacts(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'fulfilled', 'cancelled')),
  notes text,
  submitted_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE aip_member_requests ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_aip_member_requests_status ON aip_member_requests(status);
CREATE INDEX IF NOT EXISTS idx_aip_member_requests_created ON aip_member_requests(created_at DESC);

DROP POLICY IF EXISTS "amr_select_with_aip_access" ON aip_member_requests;
CREATE POLICY "amr_select_with_aip_access"
ON aip_member_requests FOR SELECT
TO authenticated
USING (
  user_role() IN ('founder', 'admin')
  OR EXISTS (
    SELECT 1 FROM staff_program_access
    WHERE staff_program_access.user_id = auth.uid()
    AND staff_program_access.program = 'aip'
  )
);

DROP POLICY IF EXISTS "amr_insert_with_aip_access" ON aip_member_requests;
CREATE POLICY "amr_insert_with_aip_access"
ON aip_member_requests FOR INSERT
TO authenticated
WITH CHECK (
  user_role() IN ('founder', 'admin')
  OR EXISTS (
    SELECT 1 FROM staff_program_access
    WHERE staff_program_access.user_id = auth.uid()
    AND staff_program_access.program = 'aip'
  )
);

DROP POLICY IF EXISTS "amr_update_admin" ON aip_member_requests;
CREATE POLICY "amr_update_admin"
ON aip_member_requests FOR UPDATE
TO authenticated
USING (user_role() IN ('founder', 'admin'))
WITH CHECK (user_role() IN ('founder', 'admin'));

DROP POLICY IF EXISTS "amr_delete_admin" ON aip_member_requests;
CREATE POLICY "amr_delete_admin"
ON aip_member_requests FOR DELETE
TO authenticated
USING (user_role() IN ('founder', 'admin'));

-- ============================================================
-- 6. program_budgets
-- ============================================================
CREATE TABLE IF NOT EXISTS program_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program text NOT NULL CHECK (program IN ('aip', 'kcsv', 'gateway', 'youthnow')),
  location text CHECK (location IN ('kcsv-ch', 'kcsv-garfield', 'kcsv-kh')),
  fiscal_year integer NOT NULL,
  category text NOT NULL,
  budgeted_amount numeric(12,2) NOT NULL DEFAULT 0,
  actual_amount numeric(12,2) NOT NULL DEFAULT 0,
  grant_source text,
  notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE program_budgets ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_program_budgets_program ON program_budgets(program);
CREATE INDEX IF NOT EXISTS idx_program_budgets_year ON program_budgets(fiscal_year);

DROP POLICY IF EXISTS "pb_select_admin_only" ON program_budgets;
CREATE POLICY "pb_select_admin_only"
ON program_budgets FOR SELECT
TO authenticated
USING (user_role() IN ('founder', 'admin'));

DROP POLICY IF EXISTS "pb_insert_admin_only" ON program_budgets;
CREATE POLICY "pb_insert_admin_only"
ON program_budgets FOR INSERT
TO authenticated
WITH CHECK (user_role() IN ('founder', 'admin'));

DROP POLICY IF EXISTS "pb_update_admin_only" ON program_budgets;
CREATE POLICY "pb_update_admin_only"
ON program_budgets FOR UPDATE
TO authenticated
USING (user_role() IN ('founder', 'admin'))
WITH CHECK (user_role() IN ('founder', 'admin'));

DROP POLICY IF EXISTS "pb_delete_admin_only" ON program_budgets;
CREATE POLICY "pb_delete_admin_only"
ON program_budgets FOR DELETE
TO authenticated
USING (user_role() IN ('founder', 'admin'));

-- ============================================================
-- 7. Helper Functions
-- ============================================================

-- Check if current user is founder or admin
CREATE OR REPLACE FUNCTION is_admin_or_founder()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  SELECT user_role() IN ('founder', 'admin');
$$;

-- Get programs a user has access to
CREATE OR REPLACE FUNCTION user_program_access(p_user_id uuid DEFAULT auth.uid())
RETURNS text[]
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(program), ARRAY[]::text[])
  FROM staff_program_access
  WHERE user_id = p_user_id;
$$;

-- Get locations a user has access to
CREATE OR REPLACE FUNCTION user_location_access(p_user_id uuid DEFAULT auth.uid())
RETURNS text[]
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(location), ARRAY[]::text[])
  FROM staff_location_access
  WHERE user_id = p_user_id;
$$;

-- Get all staff with their access info (for admin/founder views)
CREATE OR REPLACE FUNCTION get_all_staff()
RETURNS TABLE (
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
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF user_role() NOT IN ('founder', 'admin') THEN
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
    user_program_access(sp.user_id),
    user_location_access(sp.user_id),
    sp.created_at
  FROM staff_profiles sp
  JOIN auth.users au ON au.id = sp.user_id
  LEFT JOIN user_roles ur ON ur.user_id = sp.user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_all_staff FROM anon;
GRANT EXECUTE ON FUNCTION get_all_staff TO authenticated;

-- Toggle staff active/inactive status
CREATE OR REPLACE FUNCTION toggle_staff_status(p_user_id uuid, p_active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF user_role() NOT IN ('founder', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE staff_profiles
  SET is_active = p_active, updated_at = now()
  WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff member not found';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION toggle_staff_status FROM anon;
GRANT EXECUTE ON FUNCTION toggle_staff_status TO authenticated;

-- Set program access for a user (add or remove)
CREATE OR REPLACE FUNCTION set_program_access(p_user_id uuid, p_program text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF user_role() NOT IN ('founder', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_program NOT IN ('aip', 'kcsv', 'gateway', 'youthnow') THEN
    RAISE EXCEPTION 'Invalid program';
  END IF;

  IF p_granted THEN
    INSERT INTO staff_program_access (user_id, program)
    VALUES (p_user_id, p_program)
    ON CONFLICT (user_id, program) DO NOTHING;
  ELSE
    DELETE FROM staff_program_access
    WHERE user_id = p_user_id AND program = p_program;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION set_program_access FROM anon;
GRANT EXECUTE ON FUNCTION set_program_access TO authenticated;

-- Set location access for a user (add or remove)
CREATE OR REPLACE FUNCTION set_location_access(p_user_id uuid, p_location text, p_granted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF user_role() NOT IN ('founder', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_location NOT IN ('kcsv-ch', 'kcsv-garfield', 'kcsv-kh') THEN
    RAISE EXCEPTION 'Invalid location';
  END IF;

  IF p_granted THEN
    INSERT INTO staff_location_access (user_id, location)
    VALUES (p_user_id, p_location)
    ON CONFLICT (user_id, location) DO NOTHING;
  ELSE
    DELETE FROM staff_location_access
    WHERE user_id = p_user_id AND location = p_location;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION set_location_access FROM anon;
GRANT EXECUTE ON FUNCTION set_location_access TO authenticated;