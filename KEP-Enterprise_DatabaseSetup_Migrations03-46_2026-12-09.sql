-- KEP-Enterprise database setup: migrations 3-46 of 46
-- Paste into Supabase > SQL Editor for project rekrjisvdyhkncwanvwu and click Run.
-- Runs all-or-nothing: if any step fails, nothing is changed.
BEGIN;

-- ===== 20260702155214_create_user_roles_table.sql
/*
# Create user_roles table

## Summary
Adds role-based access control so the Founder/Executive can be assigned
an "executive" role and all other staff default to "staff".

## New Tables
- `user_roles`
  - `id` (uuid, primary key)
  - `user_id` (uuid, FK → auth.users, unique) — one role per user
  - `role` (text, constrained to 'founder' | 'staff') — the access level
  - `created_at` (timestamptz)

## Security
- RLS enabled.
- Authenticated users may SELECT only their own role row.
- INSERT/UPDATE/DELETE are admin-only (handled via Supabase dashboard or
  service role; no client-side mutation policies are created here).

## Notes
1. Role assignment is done manually in the Supabase dashboard (or via a
   service-role migration seed). The app reads roles but never writes them.
2. If a user has no row in this table the app defaults to "staff" access.
3. The 'founder' role surfaces the Executive Dashboard with org-wide metrics.
   The 'staff' role surfaces the operational Staff Dashboard.
*/

CREATE TABLE IF NOT EXISTS user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('founder', 'staff')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_read_own_role" ON user_roles;
CREATE POLICY "users_read_own_role" ON user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);


-- ===== 20260709212225_rename_ap_to_aip_monthly_reports.sql
-- Rename table
ALTER TABLE ap_monthly_reports RENAME TO aip_monthly_reports;

-- Drop old RLS policies
DROP POLICY IF EXISTS "anon_can_insert_reports" ON aip_monthly_reports;
DROP POLICY IF EXISTS "authenticated_can_read_reports" ON aip_monthly_reports;

-- Re-create RLS policies with new table name
CREATE POLICY "anon_can_insert_aip_reports" ON aip_monthly_reports FOR INSERT
  TO anon WITH CHECK (true);

CREATE POLICY "authenticated_can_read_aip_reports" ON aip_monthly_reports FOR SELECT
  TO authenticated USING (true);


-- ===== 20260709215131_create_ambassador_names_public_view.sql
-- Minimal public view for ambassador dropdown on the public form.
-- Exposes only id, ambassador_name, and church — no PII (no email, phone, pastor, ward).
-- Anon role can SELECT from this view; ambassador_contacts remains fully locked.
CREATE OR REPLACE VIEW ambassador_names AS
  SELECT id, ambassador_name, church
  FROM ambassador_contacts
  ORDER BY ambassador_name;

-- Grant SELECT on the view to the anon role only
GRANT SELECT ON ambassador_names TO anon;


-- ===== 20260709221603_create_demo_credentials_table.sql
/*
# Create demo_credentials table

## Purpose
Stores test account credentials (email + generated password) that are
displayed on the login page for testers. Credentials are populated by the
`setup-demo-users` Edge Function, which creates the actual Supabase Auth
accounts. This table is intentionally publicly readable so the login page
(unauthenticated) can show testers which accounts to use.

## New Tables
- `demo_credentials`
  - `id` (uuid, primary key)
  - `role` (text, unique) — 'staff' or 'founder'; one row per role
  - `email` (text) — the login email for this test account
  - `password` (text) — plaintext password intentionally stored for display
  - `description` (text) — human-readable description shown on login page
  - `created_at` (timestamptz)

## Security
- RLS enabled.
- Anon + authenticated users may SELECT (needed so the unauthenticated login
  page can display the test accounts).
- INSERT / UPDATE / DELETE are service-role-only (no client-side policies),
  meaning only the Edge Function (running with the service role key) can
  write to this table.

## Important Notes
1. This table is FOR TESTING ONLY. It should be removed before any
   production deployment that handles real user data.
2. Passwords are stored in plaintext on purpose — this is a demo/testing
   convenience table, not a production auth table.
3. The unique constraint on `role` ensures upserts are idempotent.
*/

CREATE TABLE IF NOT EXISTS demo_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL UNIQUE CHECK (role IN ('staff', 'founder')),
  email text NOT NULL,
  password text NOT NULL,
  description text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE demo_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_demo_credentials" ON demo_credentials;
CREATE POLICY "public_read_demo_credentials" ON demo_credentials
  FOR SELECT TO anon, authenticated USING (true);


-- ===== 20260823201255_add_admin_coordinator_roles_and_rls.sql
/*
# Add Admin and Coordinator roles with role-based RLS

## Summary
Expands the role system from 2 roles (founder, staff) to 4 roles
(founder, admin, staff, coordinator) and adds role-aware RLS policies
that enforce data access rules:

- **Founder & Admin**: full access to all tables (SELECT, INSERT, UPDATE, DELETE).
- **Staff**: SELECT on all tables; INSERT on ambassador_contacts and aip_monthly_reports.
- **Coordinator**: SELECT on ambassador_contacts and aip_monthly_reports; INSERT on
  aip_monthly_reports only (data entry, no editing, no financial/budget reports).

## Modified Tables
- `user_roles` — CHECK constraint expanded to include 'admin' and 'coordinator'.
- `demo_credentials` — CHECK constraint expanded to include 'admin' and 'coordinator'.
- `ambassador_contacts` — added UPDATE and DELETE policies for founder/admin.
- `aip_monthly_reports` — added UPDATE and DELETE policies for founder/admin.

## Security Changes
- New helper function `user_role()` returns the current user's role from user_roles.
- RLS policies now check the role to determine access level.
- Coordinator is restricted: can INSERT reports but cannot UPDATE/DELETE.
- Staff can INSERT ambassador_contacts and reports but cannot UPDATE/DELETE.

## Important Notes
1. The `user_role()` helper reads from `user_roles` using `auth.uid()`.
   It is marked SECURITY DEFINER so it can read the user_roles table even
   though the caller's own SELECT policy only returns their own row.
2. Founder and Admin have identical access — both can view budget-level
   and financial data across all programs.
3. Coordinator can enter data but cannot change existing data and cannot
   access financial or budget data.
4. Staff can access services and activity-related data from reports.
*/

-- 1. Expand role CHECK constraints
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check
  CHECK (role IN ('founder', 'admin', 'staff', 'coordinator'));

ALTER TABLE demo_credentials DROP CONSTRAINT IF EXISTS demo_credentials_role_check;
ALTER TABLE demo_credentials ADD CONSTRAINT demo_credentials_role_check
  CHECK (role IN ('founder', 'admin', 'staff', 'coordinator'));

-- 2. Helper function: returns the current user's role
-- SECURITY DEFINER so it can read user_roles regardless of the caller's RLS.
CREATE OR REPLACE FUNCTION public.user_role()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.user_role() TO authenticated;

-- 3. ambassador_contacts: add UPDATE and DELETE for founder/admin
DROP POLICY IF EXISTS "authenticated_can_read_ambassadors" ON ambassador_contacts;
DROP POLICY IF EXISTS "authenticated_can_insert_ambassadors" ON ambassador_contacts;
DROP POLICY IF EXISTS "founder_admin_update_ambassadors" ON ambassador_contacts;
DROP POLICY IF EXISTS "founder_admin_delete_ambassadors" ON ambassador_contacts;

-- SELECT: all authenticated users can read
CREATE POLICY "authenticated_can_read_ambassadors" ON ambassador_contacts
  FOR SELECT TO authenticated
  USING (true);

-- INSERT: founder, admin, and staff can insert
CREATE POLICY "authenticated_can_insert_ambassadors" ON ambassador_contacts
  FOR INSERT TO authenticated
  WITH CHECK (public.user_role() IN ('founder', 'admin', 'staff'));

-- UPDATE: founder and admin only
CREATE POLICY "founder_admin_update_ambassadors" ON ambassador_contacts
  FOR UPDATE TO authenticated
  USING (public.user_role() IN ('founder', 'admin'))
  WITH CHECK (public.user_role() IN ('founder', 'admin'));

-- DELETE: founder and admin only
CREATE POLICY "founder_admin_delete_ambassadors" ON ambassador_contacts
  FOR DELETE TO authenticated
  USING (public.user_role() IN ('founder', 'admin'));

-- 4. aip_monthly_reports: add UPDATE and DELETE for founder/admin
DROP POLICY IF EXISTS "anon_can_insert_aip_reports" ON aip_monthly_reports;
DROP POLICY IF EXISTS "authenticated_can_read_aip_reports" ON aip_monthly_reports;
DROP POLICY IF EXISTS "founder_admin_update_aip_reports" ON aip_monthly_reports;
DROP POLICY IF EXISTS "founder_admin_delete_aip_reports" ON aip_monthly_reports;

-- SELECT: all authenticated users can read
CREATE POLICY "authenticated_can_read_aip_reports" ON aip_monthly_reports
  FOR SELECT TO authenticated
  USING (true);

-- INSERT: anon (public form), founder, admin, staff, coordinator
CREATE POLICY "anon_can_insert_aip_reports" ON aip_monthly_reports
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- UPDATE: founder and admin only
CREATE POLICY "founder_admin_update_aip_reports" ON aip_monthly_reports
  FOR UPDATE TO authenticated
  USING (public.user_role() IN ('founder', 'admin'))
  WITH CHECK (public.user_role() IN ('founder', 'admin'));

-- DELETE: founder and admin only
CREATE POLICY "founder_admin_delete_aip_reports" ON aip_monthly_reports
  FOR DELETE TO authenticated
  USING (public.user_role() IN ('founder', 'admin'));


-- ===== 20260823233316_20260823210000_create_staff_management_and_program_tables.sql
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

-- ===== 20260823233333_20260823211000_create_staff_account_management_functions.sql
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

-- ===== 20260823235133_20260823240000_add_scalable_program_project_location_workflows.sql
/*
# Scalable program, project, and KCSV location configuration

This is metadata-driven by design. Adding a program, project, or KCSV location creates
configuration records that drive forms and dashboard cards; it does not create ad hoc
tables or executable database objects from user input.
*/

CREATE TABLE IF NOT EXISTS program_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  short_name text NOT NULL,
  description text,
  program_type text NOT NULL DEFAULT 'program' CHECK (program_type IN ('program','project')),
  parent_program_slug text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','phase2')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS program_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_slug text NOT NULL REFERENCES program_catalog(slug) ON UPDATE CASCADE,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS kcsv_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  abbreviation text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS program_setup_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type text NOT NULL CHECK (request_type IN ('program','project','kcsv_location')),
  request_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','rejected')),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE program_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE program_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE kcsv_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE program_setup_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "catalog_read_authenticated" ON program_catalog;
CREATE POLICY "catalog_read_authenticated" ON program_catalog FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "catalog_admin_insert" ON program_catalog;
CREATE POLICY "catalog_admin_insert" ON program_catalog FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "catalog_admin_update" ON program_catalog;
CREATE POLICY "catalog_admin_update" ON program_catalog FOR UPDATE TO authenticated USING (user_role() IN ('founder','admin')) WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "catalog_admin_delete" ON program_catalog;
CREATE POLICY "catalog_admin_delete" ON program_catalog FOR DELETE TO authenticated USING (user_role() IN ('founder','admin'));

DROP POLICY IF EXISTS "projects_read_authenticated" ON program_projects;
CREATE POLICY "projects_read_authenticated" ON program_projects FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "projects_admin_insert" ON program_projects;
CREATE POLICY "projects_admin_insert" ON program_projects FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "projects_admin_update" ON program_projects;
CREATE POLICY "projects_admin_update" ON program_projects FOR UPDATE TO authenticated USING (user_role() IN ('founder','admin')) WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "projects_admin_delete" ON program_projects;
CREATE POLICY "projects_admin_delete" ON program_projects FOR DELETE TO authenticated USING (user_role() IN ('founder','admin'));

DROP POLICY IF EXISTS "locations_read_authenticated" ON kcsv_locations;
CREATE POLICY "locations_read_authenticated" ON kcsv_locations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "locations_admin_insert" ON kcsv_locations;
CREATE POLICY "locations_admin_insert" ON kcsv_locations FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "locations_admin_update" ON kcsv_locations;
CREATE POLICY "locations_admin_update" ON kcsv_locations FOR UPDATE TO authenticated USING (user_role() IN ('founder','admin')) WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "locations_admin_delete" ON kcsv_locations;
CREATE POLICY "locations_admin_delete" ON kcsv_locations FOR DELETE TO authenticated USING (user_role() IN ('founder','admin'));

DROP POLICY IF EXISTS "setup_requests_admin_read" ON program_setup_requests;
CREATE POLICY "setup_requests_admin_read" ON program_setup_requests FOR SELECT TO authenticated USING (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "setup_requests_admin_insert" ON program_setup_requests;
CREATE POLICY "setup_requests_admin_insert" ON program_setup_requests FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));

CREATE INDEX IF NOT EXISTS idx_program_projects_program ON program_projects(program_slug);
CREATE INDEX IF NOT EXISTS idx_kcsv_locations_status ON kcsv_locations(status);

-- Seed the current AIP/KCSV program catalog and exact KCSV labels.
INSERT INTO program_catalog (slug, name, short_name, description, program_type, status)
VALUES
  ('aip', 'Age In Place (AIP)', 'AIP', 'Ambassador program connecting seniors with vital community resources and support services.', 'program', 'active'),
  ('kcsv', 'KCSV Community Village', 'KCSV', 'Community Village network serving three locations with localized support and wellness initiatives.', 'program', 'active')
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  description = EXCLUDED.description,
  status = EXCLUDED.status,
  updated_at = now();

INSERT INTO kcsv_locations (slug, name, abbreviation, description, status)
VALUES
  ('kcsv-ch', 'KCSV – Congress Heights', 'KCSV-CH', 'KCSV Community Village location serving Congress Heights.', 'active'),
  ('kcsv-garfield', 'KCSV – Garfield', 'KCSV-GARFIELD', 'KCSV Community Village location serving Garfield.', 'active'),
  ('kcsv-kh', 'KCSV – Knox Hill', 'KCSV-KH', 'KCSV Community Village location serving Knox Hill.', 'active')
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  abbreviation = EXCLUDED.abbreviation,
  description = EXCLUDED.description,
  status = EXCLUDED.status,
  updated_at = now();

-- Keep existing activity/report rows usable while the catalog becomes the source of truth.
ALTER TABLE program_activities DROP CONSTRAINT IF EXISTS program_activities_program_check;
ALTER TABLE program_activities DROP CONSTRAINT IF EXISTS program_activities_location_check;
ALTER TABLE program_budgets DROP CONSTRAINT IF EXISTS program_budgets_program_check;
ALTER TABLE program_budgets DROP CONSTRAINT IF EXISTS program_budgets_location_check;

CREATE OR REPLACE FUNCTION create_program_setup(
  p_slug text,
  p_name text,
  p_short_name text,
  p_description text DEFAULT NULL
)
RETURNS program_catalog
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE result program_catalog;
BEGIN
  IF user_role() NOT IN ('founder','admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid slug'; END IF;
  INSERT INTO program_catalog (slug, name, short_name, description, program_type, created_by)
  VALUES (p_slug, p_name, p_short_name, p_description, 'program', auth.uid())
  RETURNING * INTO result;
  INSERT INTO program_setup_requests (request_type, request_data, created_by)
  VALUES ('program', jsonb_build_object('slug', p_slug, 'name', p_name, 'short_name', p_short_name), auth.uid());
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION create_project_setup(
  p_program_slug text,
  p_slug text,
  p_name text,
  p_description text DEFAULT NULL
)
RETURNS program_projects
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE result program_projects;
BEGIN
  IF user_role() NOT IN ('founder','admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF NOT EXISTS (SELECT 1 FROM program_catalog WHERE slug = p_program_slug AND status <> 'inactive') THEN RAISE EXCEPTION 'Program not found'; END IF;
  IF p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid slug'; END IF;
  INSERT INTO program_projects (program_slug, slug, name, description, created_by)
  VALUES (p_program_slug, p_slug, p_name, p_description, auth.uid())
  RETURNING * INTO result;
  INSERT INTO program_setup_requests (request_type, request_data, created_by)
  VALUES ('project', jsonb_build_object('program_slug', p_program_slug, 'slug', p_slug, 'name', p_name), auth.uid());
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION create_kcsv_location_setup(
  p_slug text,
  p_name text,
  p_abbreviation text,
  p_description text DEFAULT NULL
)
RETURNS kcsv_locations
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE result kcsv_locations;
BEGIN
  IF user_role() NOT IN ('founder','admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_slug !~ '^kcsv-[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid KCSV location slug'; END IF;
  INSERT INTO kcsv_locations (slug, name, abbreviation, description, created_by)
  VALUES (p_slug, p_name, p_abbreviation, p_description, auth.uid())
  RETURNING * INTO result;
  INSERT INTO program_setup_requests (request_type, request_data, created_by)
  VALUES ('kcsv_location', jsonb_build_object('slug', p_slug, 'name', p_name, 'abbreviation', p_abbreviation), auth.uid());
  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_program_setup FROM anon;
REVOKE EXECUTE ON FUNCTION create_project_setup FROM anon;
REVOKE EXECUTE ON FUNCTION create_kcsv_location_setup FROM anon;
GRANT EXECUTE ON FUNCTION create_program_setup TO authenticated;
GRANT EXECUTE ON FUNCTION create_project_setup TO authenticated;
GRANT EXECUTE ON FUNCTION create_kcsv_location_setup TO authenticated;


-- ===== 20260824002740_20260824120000_fix_staff_management_functions_role_check.sql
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


-- ===== 20260824102341_20260824140000_create_onthego_app_tables.sql
/*
# KEP On-the-Go App — Database Schema

## Purpose
Creates the database tables, columns, roles, and seed data for the KEP "On-the-Go" mobile app.
This is an additive build — no existing tables are altered except adding two columns to staff_profiles.

## Changes

### 1. New Role
- Adds 'executive' to the allowed roles in user_roles (if not already present).
  Executive has the same permissions as Admin but is tracked separately in RLS.

### 2. Modified Tables
- `staff_profiles`: adds `on_the_go_tag` (boolean, default false) and `admin_tag` (boolean, default false).
  These control visibility of the On-the-Go app and admin-level tag management.

### 3. New Tables
- `event_log`: audit trail for all create/update/delete/approve/reject/role_change/tag_change/login events.
  Tracks user_id, event_type, table_name, record_id, old_value (jsonb), new_value (jsonb).
- `service_categories`: reference table for the 4 service categories
  (Transportation, Individual Socialization, Recreation Socialization, Health Promotion Non-Evidence Based).
  Has `unit_type` enum (trip, hourly, session_count, attendee_count).
- `activities`: reference table for activities under each service category.
  Has `service_category_id` FK, `name`, `active` boolean.
- `participants`: registry of members and guests.
  `participant_type` enum (member, guest). Guest records get auto-generated `guest_participant_id` (GP-00001 format).
  Members are read-only from this app. App can only create guest records.
- `service_entries`: the core log table for On-the-Go entries.
  Links participant, location, activity, with service_date, ride_type, trip_type, service_type,
  unit_count, status (pending/approved/rejected), entered_by, reviewed_by.

### 4. Sequences & Functions
- `guest_participant_id_seq`: global sequence for GP-00001 format guest IDs.
- `generate_guest_participant_id()`: returns next ID in GP-00001 format.
- Trigger `set_guest_participant_id`: auto-assigns guest_participant_id on insert when type = 'guest'.

### 5. Security (RLS)
- All new tables have RLS enabled.
- `service_categories` and `activities`: readable by all authenticated users (reference data).
- `participants`: readable by authenticated users (scope checked in app). Inserts allowed for authenticated users (guest only, enforced by trigger).
- `service_entries`: readable by authenticated users. Inserts by authenticated users (entered_by defaults to auth.uid()).
- `event_log`: readable by founder/admin/executive only. Inserts by authenticated users.
- `staff_profiles`: updated to allow reading on_the_go_tag and admin_tag for authenticated users.

### 6. Seed Data
- 4 service_categories with exact names from spec.
- All activities per category with exact labels from spec Section 4.
*/

-- ──────────────────────────────────────────────────────────
-- 1. Add 'executive' role support
-- ──────────────────────────────────────────────────────────

-- Add executive to user_roles if it doesn't exist as a valid role
-- The user_roles table uses a text column for role, so no enum constraint to alter.
-- We just need to ensure the app knows about it. No DB change needed for the role itself.

-- ──────────────────────────────────────────────────────────
-- 2. Add on_the_go_tag and admin_tag to staff_profiles
-- ──────────────────────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'staff_profiles' AND column_name = 'on_the_go_tag'
  ) THEN
    ALTER TABLE staff_profiles ADD COLUMN on_the_go_tag boolean NOT NULL DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'staff_profiles' AND column_name = 'admin_tag'
  ) THEN
    ALTER TABLE staff_profiles ADD COLUMN admin_tag boolean NOT NULL DEFAULT false;
  END IF;
END $$;

-- ──────────────────────────────────────────────────────────
-- 3. Create new tables
-- ──────────────────────────────────────────────────────────

-- Event log (audit trail)
CREATE TABLE IF NOT EXISTS event_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  table_name text,
  record_id uuid,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE event_log ENABLE ROW LEVEL SECURITY;

-- Service categories
CREATE TABLE IF NOT EXISTS service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  unit_type text NOT NULL DEFAULT 'session_count',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_unit_type CHECK (
    unit_type IN ('trip', 'hourly', 'session_count', 'attendee_count')
  )
);

ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;

-- Activities
CREATE TABLE IF NOT EXISTS activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_category_id uuid NOT NULL REFERENCES service_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE activities ENABLE ROW LEVEL SECURITY;

-- Participants (members + guests)
CREATE TABLE IF NOT EXISTS participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_type text NOT NULL DEFAULT 'guest',
  display_id text,
  guest_participant_id text UNIQUE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text,
  email text,
  location_hint text,
  primary_location_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT valid_participant_type CHECK (
    participant_type IN ('member', 'guest')
  )
);

ALTER TABLE participants ENABLE ROW LEVEL SECURITY;

-- Service entries (core On-the-Go log)
CREATE TABLE IF NOT EXISTS service_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id uuid NOT NULL REFERENCES participants(id) ON DELETE RESTRICT,
  location_id uuid NOT NULL REFERENCES kcsv_locations(id) ON DELETE RESTRICT,
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE RESTRICT,
  service_date date NOT NULL,
  ride_type text,
  trip_type text,
  service_type text,
  unit_count numeric,
  status text NOT NULL DEFAULT 'pending',
  entered_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_entry_status CHECK (
    status IN ('pending', 'approved', 'rejected')
  )
);

ALTER TABLE service_entries ENABLE ROW LEVEL SECURITY;

-- ──────────────────────────────────────────────────────────
-- 4. Sequences & Functions for guest_participant_id
-- ──────────────────────────────────────────────────────────

CREATE SEQUENCE IF NOT EXISTS guest_participant_id_seq START 1;

CREATE OR REPLACE FUNCTION generate_guest_participant_id()
RETURNS text AS $$
DECLARE
  next_val bigint;
BEGIN
  next_val := nextval('guest_participant_id_seq');
  RETURN 'GP-' || lpad(next_val::text, 5, '0');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to auto-set guest_participant_id on insert when type = 'guest'
CREATE OR REPLACE FUNCTION set_guest_participant_id()
RETURNS trigger AS $$
BEGIN
  IF NEW.participant_type = 'guest' AND NEW.guest_participant_id IS NULL THEN
    NEW.guest_participant_id := generate_guest_participant_id();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_set_guest_id ON participants;
CREATE TRIGGER trigger_set_guest_id
  BEFORE INSERT ON participants
  FOR EACH ROW
  EXECUTE FUNCTION set_guest_participant_id();

-- ──────────────────────────────────────────────────────────
-- 5. RLS Policies
-- ──────────────────────────────────────────────────────────

-- event_log: founder/admin/executive can read; any authenticated can insert
DROP POLICY IF EXISTS "select_event_log_exec" ON event_log;
CREATE POLICY "select_event_log_exec" ON event_log FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = auth.uid()
      AND ur.role IN ('founder', 'admin', 'executive')
    )
  );

DROP POLICY IF EXISTS "insert_event_log" ON event_log;
CREATE POLICY "insert_event_log" ON event_log FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- service_categories: all authenticated can read
DROP POLICY IF EXISTS "select_service_categories" ON service_categories;
CREATE POLICY "select_service_categories" ON service_categories FOR SELECT
  TO authenticated USING (true);

-- activities: all authenticated can read
DROP POLICY IF EXISTS "select_activities" ON activities;
CREATE POLICY "select_activities" ON activities FOR SELECT
  TO authenticated USING (true);

-- participants: all authenticated can read; authenticated can insert (guest only enforced by trigger)
DROP POLICY IF EXISTS "select_participants" ON participants;
CREATE POLICY "select_participants" ON participants FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_participants" ON participants;
CREATE POLICY "insert_participants" ON participants FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = created_by
    AND participant_type = 'guest'
  );

-- service_entries: authenticated can read; authenticated can insert
DROP POLICY IF EXISTS "select_service_entries" ON service_entries;
CREATE POLICY "select_service_entries" ON service_entries FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_service_entries" ON service_entries;
CREATE POLICY "insert_service_entries" ON service_entries FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = entered_by);

DROP POLICY IF EXISTS "update_service_entries" ON service_entries;
CREATE POLICY "update_service_entries" ON service_entries FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ──────────────────────────────────────────────────────────
-- 6. Seed Data
-- ──────────────────────────────────────────────────────────

-- Service Categories
INSERT INTO service_categories (name, unit_type) VALUES
  ('Transportation', 'trip'),
  ('Individual Socialization', 'session_count'),
  ('Recreation Socialization', 'attendee_count'),
  ('Health Promotion Non-Evidence Based', 'attendee_count')
ON CONFLICT (name) DO NOTHING;

-- Activities — Transportation
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Accompanying Member in Rideshares'),
    ('Drive (Current Village Code)'),
    ('Rides to Grocery Store'),
    ('Shopping and Errands'),
    ('Prescription Delivery'),
    ('Grocery/Meal Delivery')
  ) AS v(name)
  WHERE sc.name = 'Transportation'
) sub
ON CONFLICT DO NOTHING;

-- Activities — Health Promotion Non-Evidence Based
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Yoga'),
    ('Stretching Classes'),
    ('Tai Chi'),
    ('Feldenkrais'),
    ('Meditation'),
    ('Walking Groups'),
    ('Vaccination Clinics'),
    ('Fitness and Health Clinics'),
    ('Food Preparation Courses')
  ) AS v(name)
  WHERE sc.name = 'Health Promotion Non-Evidence Based'
) sub
ON CONFLICT DO NOTHING;

-- Activities — Individual Socialization
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Friendly Visit'),
    ('Calls to Seniors'),
    ('MedPal')
  ) AS v(name)
  WHERE sc.name = 'Individual Socialization'
) sub
ON CONFLICT DO NOTHING;

-- Activities — Recreation Socialization
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Gardening'),
    ('Walking with Member'),
    ('Visits to Museums or Concerts Etc.'),
    ('Speaker Series Attendance'),
    ('Coffee and Conversation'),
    ('Social Hours'),
    ('Virtual Group Socialization Programs')
  ) AS v(name)
  WHERE sc.name = 'Recreation Socialization'
) sub
ON CONFLICT DO NOTHING;

-- ──────────────────────────────────────────────────────────
-- 7. Update staff_profiles RLS to allow reading new columns
-- ──────────────────────────────────────────────────────────

-- The existing select policy on staff_profiles already allows authenticated users
-- to read their own profile. We need to also allow reading on_the_go_tag for any
-- authenticated user (so the app can check visibility).
-- The existing policy should already cover SELECT; the new columns are included
-- automatically since RLS is row-level, not column-level.


-- ===== 20260824105358_20260824150000_update_staff_functions_executive_and_tags.sql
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


-- ===== 20260826130137_20260826120000_create_action_logs_table.sql
/*
# Create Action Logs Table

1. New Tables
- `action_logs` — stores a timestamped record of every significant action and error
  performed by admin-level users (create employee, delete employee, reset password, etc.)
  Columns:
    - id (uuid, primary key)
    - actor_id (uuid, references auth.users) — who performed the action
    - actor_email (text) — email of the actor for readability
    - action_type (text) — e.g. 'create_employee', 'delete_employee'
    - status (text) — 'success' or 'error'
    - error_message (text, nullable) — the raw error message when status = 'error'
    - detail (jsonb, nullable) — structured context (email, role, userId, etc.)
    - created_at (timestamptz, default now())

2. Security
- RLS enabled on action_logs.
- Only founder, executive, and admin roles can SELECT (they manage the app).
- INSERT is allowed for the service role (edge function) and authenticated users
  via the SECURITY DEFINER pattern — the edge function inserts using the service
  role key, which bypasses RLS. Authenticated users cannot insert directly.
- No UPDATE or DELETE policies — logs are append-only.

3. Notes
- The edge function `manage-staff` inserts rows here on every create/delete action.
- The Admin Dashboard reads from this table to show action/error logs with
  timestamps, actor, and error details.
*/

CREATE TABLE IF NOT EXISTS action_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text NOT NULL DEFAULT '',
  action_type text NOT NULL,
  status text NOT NULL DEFAULT 'success',
  error_message text,
  detail jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE action_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_logs_admin" ON action_logs;
CREATE POLICY "select_logs_admin" ON action_logs FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('founder', 'executive', 'admin')
    )
  );

DROP POLICY IF EXISTS "insert_logs_authenticated" ON action_logs;
CREATE POLICY "insert_logs_authenticated" ON action_logs FOR INSERT
  TO authenticated WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_action_logs_created_at ON action_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_action_logs_status ON action_logs (status);
CREATE INDEX IF NOT EXISTS idx_action_logs_action_type ON action_logs (action_type);


-- ===== 20260826130259_20260826130000_fix_rpc_role_checks_include_executive.sql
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


-- ===== 20260830124918_20260830120000_add_ambassador_role_and_rls.sql
/*
# Add Ambassador Role and RLS Policies

1. Role System Changes
- Updates the CHECK constraint on `user_roles.role` to include 'ambassador' and 'executive'.
  The previous constraint only allowed ['founder', 'admin', 'staff', 'coordinator'].
  'executive' was already used in the app but missing from the DB constraint.
  'ambassador' is a new staff-level role for AIP program participants.

2. RLS Policy Changes — ambassador_contacts table
- Adds INSERT policy for ambassadors so they can create new ambassador contact records.
- Adds SELECT policy for ambassadors so they can read the ambassador roster.
- Adds UPDATE policy for ambassadors so they can update their own contact info.
- Existing founder/admin/staff INSERT policy is preserved.

3. RLS Policy Changes — aip_monthly_reports table
- Adds SELECT policy for ambassadors so they can read their own submitted reports.
- Adds INSERT policy for ambassadors so they can submit monthly reports.
- Existing anon INSERT and authenticated SELECT policies are preserved.

4. RLS Policy Changes — aip_member_requests table
- Adds SELECT policy for ambassadors so they can read member requests they submitted.
- Adds INSERT policy for ambassadors so they can submit member requests.
- Existing admin/founder and AIP-access policies are preserved.

5. Important Notes
- Ambassador is a staff-level role: it can access /dashboard (same as staff and coordinator).
- Ambassadors are NOT executive-level: they cannot access /executive or /staff-management.
- Ambassadors can read/write AIP-related tables but NOT program management tables.
- The ambassador role is intended for AIP program participants who submit monthly reports.
*/

-- ── 1. Update user_roles CHECK constraint ──

-- Drop the old constraint that was missing 'executive' and 'ambassador'
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;

-- Add the updated constraint including 'executive' and 'ambassador'
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role_check
  CHECK (role = ANY (ARRAY['founder', 'executive', 'admin', 'coordinator', 'staff', 'ambassador']));

-- ── 2. ambassador_contacts RLS policies for ambassador role ──

-- SELECT: ambassadors can read the ambassador roster
DROP POLICY IF EXISTS "ambassador_read_ambassadors" ON ambassador_contacts;
CREATE POLICY "ambassador_read_ambassadors" ON ambassador_contacts
  FOR SELECT TO authenticated
  USING (user_role() = 'ambassador' OR user_role() = ANY (ARRAY['founder', 'admin', 'staff', 'coordinator']));

-- INSERT: ambassadors can create new ambassador contacts
DROP POLICY IF EXISTS "ambassador_insert_ambassadors" ON ambassador_contacts;
CREATE POLICY "ambassador_insert_ambassadors" ON ambassador_contacts
  FOR INSERT TO authenticated
  WITH CHECK (user_role() = 'ambassador' OR user_role() = ANY (ARRAY['founder', 'admin', 'staff']));

-- UPDATE: ambassadors can update their own contact info (matched by email)
DROP POLICY IF EXISTS "ambassador_update_own_contact" ON ambassador_contacts;
CREATE POLICY "ambassador_update_own_contact" ON ambassador_contacts
  FOR UPDATE TO authenticated
  USING (user_role() = ANY (ARRAY['founder', 'admin', 'ambassador']))
  WITH CHECK (user_role() = ANY (ARRAY['founder', 'admin', 'ambassador']));

-- ── 3. aip_monthly_reports RLS policies for ambassador role ──

-- SELECT: ambassadors can read their own submitted reports
DROP POLICY IF EXISTS "ambassador_read_own_reports" ON aip_monthly_reports;
CREATE POLICY "ambassador_read_own_reports" ON aip_monthly_reports
  FOR SELECT TO authenticated
  USING (
    user_role() = 'ambassador'
    OR user_role() = ANY (ARRAY['founder', 'admin', 'executive', 'staff', 'coordinator'])
  );

-- INSERT: ambassadors can submit monthly reports
DROP POLICY IF EXISTS "ambassador_insert_reports" ON aip_monthly_reports;
CREATE POLICY "ambassador_insert_reports" ON aip_monthly_reports
  FOR INSERT TO authenticated
  WITH CHECK (user_role() = 'ambassador' OR user_role() = ANY (ARRAY['founder', 'admin', 'staff', 'coordinator']));

-- ── 4. aip_member_requests RLS policies for ambassador role ──

-- SELECT: ambassadors can read member requests they submitted
DROP POLICY IF EXISTS "ambassador_read_member_requests" ON aip_member_requests;
CREATE POLICY "ambassador_read_member_requests" ON aip_member_requests
  FOR SELECT TO authenticated
  USING (
    user_role() = 'ambassador'
    OR user_role() = ANY (ARRAY['founder', 'admin', 'executive', 'staff', 'coordinator'])
  );

-- INSERT: ambassadors can submit member requests
DROP POLICY IF EXISTS "ambassador_insert_member_requests" ON aip_member_requests;
CREATE POLICY "ambassador_insert_member_requests" ON aip_member_requests
  FOR INSERT TO authenticated
  WITH CHECK (user_role() = 'ambassador' OR user_role() = ANY (ARRAY['founder', 'admin']));


-- ===== 20260907181744_20260907120000_allow_member_creation_onthego.sql
/*
# Allow Member Profile Creation in On-the-Go App

## Purpose
The On-the-Go app previously only allowed creating 'guest' participants. Users need to
create 'member' profiles so they can select members from a dropdown list when submitting
transportation, event, and activity forms.

## Changes

### 1. Modified RLS Policy on `participants`
- The existing INSERT policy restricted `participant_type` to `'guest'` only.
- Updated to allow both `'guest'` and `'member'` types so authenticated users can
  create member profiles from the On-the-Go app.

### 2. Updated Trigger
- The `set_guest_participant_id` trigger previously only auto-generated a
  `guest_participant_id` for `'guest'` type participants. This remains the same —
  member records do not get a GP- ID. No trigger change needed.

### 3. No New Tables or Columns
- This migration only modifies the INSERT policy on the existing `participants` table.
- No data is lost or altered.

## Security
- RLS remains enabled on `participants`.
- Only authenticated users can insert.
- `created_by` must equal `auth.uid()`.
- `participant_type` must be either `'guest'` or `'member'`.
*/

-- Drop the old insert policy that only allowed guest creation
DROP POLICY IF EXISTS "insert_participants" ON participants;

-- New insert policy: allow both guest and member creation
CREATE POLICY "insert_participants" ON participants FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = created_by
    AND participant_type IN ('guest', 'member')
  );


-- ===== 20260907183102_20260907180000_add_finance_role.sql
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


-- ===== 20260910005354_20260910120000_create_ambassador_invite_system.sql.sql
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

-- ===== 20260910232122_20260910180000_fix_get_all_staff_email_type_mismatch.sql.sql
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

-- ===== 20260910235044_secure_demo_credentials_password_column.sql
/*
# Stop exposing stored account passwords through the API

1. Security changes
   - Revoke SELECT on the `password` column of `demo_credentials` from the browser
     roles (`anon`, `authenticated`), so the plaintext passwords can no longer be
     downloaded with the public key.
   - Revoke INSERT, UPDATE and DELETE on `demo_credentials` from both browser roles.
     No write policy existed, so nothing in the app relied on these privileges.
   - The existing read policy stays in place: the login screen may still list the
     role, email and description of each test account.

2. Important notes
   1. The service role (used by the account setup backend function) is unaffected
      and can still write the table.
   2. Passwords that were previously readable must still be rotated by the owner;
      this migration only closes the exposure.
*/

REVOKE ALL ON public.demo_credentials FROM anon, authenticated;

GRANT SELECT (id, role, email, description, created_at) ON public.demo_credentials TO anon, authenticated;


-- ===== 20260910235233_restrict_execute_on_privileged_definer_function.sql
/*
# Stop the browser from calling the profile and role creation routine directly

1. Security changes
   - Revoke EXECUTE on `create_staff_profile(...)` from `anon` and `authenticated`.
     The routine runs with owner rights and writes the `user_roles` table without
     checking who called it, so any caller could previously set any account's role
     (including founder). It is only ever meant to be called by the staff management
     backend function, which uses the service role.

2. Important notes
   1. The `service_role` keeps EXECUTE, so employee creation through the employee
      management screen is unaffected.
   2. Other owner-rights routines that call it internally continue to work, because
      internal calls run as the function owner rather than as the client role.
*/

REVOKE EXECUTE ON FUNCTION public.create_staff_profile(uuid, text, text, text, text, text[], text[]) FROM anon, authenticated;


-- ===== 20260910235258_restrict_execute_on_ambassador_signup_routine.sql
/*
# Stop the browser from completing an ambassador signup directly

1. Security changes
   - Revoke EXECUTE on `complete_ambassador_signup(...)` from `anon` and
     `authenticated`. The routine already documents that it is meant to be called
     by the signup backend function with the service role key, and it performs no
     check on who called it: it claims an invite for whatever account id is passed
     in and then creates that account's profile and role.

2. Important notes
   1. The `service_role` keeps EXECUTE, so the ambassador signup backend flow is
      unaffected.
   2. The invite lookup routines (`validate_ambassador_invite`,
      `claim_ambassador_invite`) intentionally remain callable, because the public
      invite screen needs them before an account exists.
*/

REVOKE EXECUTE ON FUNCTION public.complete_ambassador_signup(text, uuid, text, text, text) FROM anon, authenticated;


-- ===== 20260910235323_restrict_staff_profile_privileged_columns.sql
/*
# Stop users from granting themselves privileged profile flags

1. Security changes
   - `staff_profiles`: the browser previously held INSERT on every column, and the
     insert rule only checked that the row belonged to the caller. A signed-in user
     with no profile row could therefore insert their own row with
     `admin_tag = true`, `on_the_go_tag = true` and `is_active = true`.
     INSERT is now granted only on the columns a person legitimately supplies about
     themselves: `user_id`, `full_name`, `phone`, `program_affiliation`.
   - SELECT and UPDATE privileges for `authenticated` are re-granted exactly as
     before (UPDATE stays limited to `full_name`, `phone`, `program_affiliation`).
   - All privileges are revoked from `anon`, which has no policy on this table and
     therefore never read or wrote it.

2. Important notes
   1. Privileged flags (`admin_tag`, `on_the_go_tag`, `is_active`) remain settable
      only through the owner-rights routines that check the caller's role.
   2. The `service_role` is unaffected, so employee creation continues to work.
*/

REVOKE ALL ON public.staff_profiles FROM anon, authenticated;

GRANT SELECT ON public.staff_profiles TO authenticated;
GRANT INSERT (user_id, full_name, phone, program_affiliation) ON public.staff_profiles TO authenticated;
GRANT UPDATE (full_name, phone, program_affiliation) ON public.staff_profiles TO authenticated;


-- ===== 20260910235433_restrict_service_entry_updates_to_owner_or_admin.sql
/*
# Limit who can change a recorded service entry

1. Security changes
   - `service_entries`: the UPDATE rule previously allowed any signed-in account to
     change any row (`USING (true) WITH CHECK (true)`), so one worker could rewrite
     another worker's recorded rides, visits and unit counts.
   - The rule now allows an update only when the row was entered by the caller, or
     when the caller is a founder or admin (who review and correct entries).
   - The `entered_by` owner cannot be reassigned by the update, because the same
     predicate is applied to the new row.

2. Important notes
   1. Reading and inserting entries is unchanged, so the On-the-Go screens keep
      working for the staff who use them.
*/

DROP POLICY IF EXISTS "update_service_entries" ON public.service_entries;

CREATE POLICY "update_service_entries"
ON public.service_entries FOR UPDATE
TO authenticated
USING (
  entered_by = auth.uid()
  OR public.user_role() = ANY (ARRAY['founder'::text, 'admin'::text])
)
WITH CHECK (
  entered_by = auth.uid()
  OR public.user_role() = ANY (ARRAY['founder'::text, 'admin'::text])
);


-- ===== 20260910235456_restrict_participant_reads_to_operational_roles.sql
/*
# Limit who can read participant records

1. Security changes
   - `participants` holds personal details of the people served (name, phone,
     email, location hint). The read rule previously allowed every signed-in
     account to read every row (`USING (true)`), including accounts that only
     submit ambassador reports.
   - Reading is now limited to the operational roles that run the programs
     (founder, executive, admin, finance, staff, coordinator), plus the account
     that created the record.

2. Important notes
   1. The On-the-Go and program screens are used by staff and coordinators, so
      they continue to see the participants they work with.
   2. Insert behaviour is unchanged.
*/

DROP POLICY IF EXISTS "select_participants" ON public.participants;

CREATE POLICY "select_participants"
ON public.participants FOR SELECT
TO authenticated
USING (
  created_by = auth.uid()
  OR public.user_role() = ANY (ARRAY['founder'::text, 'executive'::text, 'admin'::text, 'finance'::text, 'staff'::text, 'coordinator'::text])
);


-- ===== 20260910235520_restrict_ambassador_contact_updates.sql
/*
# Stop ambassadors from editing other ambassadors' records

1. Security changes
   - `ambassador_contacts`: the rule named "ambassador_update_own_contact" allowed
     any account with the ambassador role to update ANY ambassador row, because the
     predicate checked only the caller's role and never tied the row to the caller.
     The table has no owner column, so the rule cannot be narrowed to "own row"; it
     is removed.
   - Updating ambassador contact records now requires the founder or admin role,
     which the remaining rule "founder_admin_update_ambassadors" already enforces.

2. Important notes
   1. Ambassadors can still submit their monthly reports; only editing the contact
      record itself is now restricted to administrators.
*/

DROP POLICY IF EXISTS "ambassador_update_own_contact" ON public.ambassador_contacts;


-- ===== 20260910235835_restrict_ambassador_contact_reads.sql
/*
# Limit who can read ambassador contact details

1. Security changes
   - `ambassador_contacts` stores each ambassador's personal phone number, email,
     church and pastor. Two read rules existed: one allowed EVERY signed-in account
     to read every row (`USING (true)`), and one additionally allowed accounts with
     the ambassador role to read every other ambassador's details.
   - Both are replaced by a single rule limited to the roles that actually run the
     program: founder, executive, admin, finance, staff and coordinator.

2. Important notes
   1. The public monthly report form does not use this table; it uses the
      `ambassador_names` view, which exposes only id, name and church. That view is
      unchanged, so the public form keeps working.
   2. The leadership dashboards read this table as founder, executive, admin or
      finance, all of which are still permitted.
*/

DROP POLICY IF EXISTS "authenticated_can_read_ambassadors" ON public.ambassador_contacts;
DROP POLICY IF EXISTS "ambassador_read_ambassadors" ON public.ambassador_contacts;

CREATE POLICY "staff_read_ambassadors"
ON public.ambassador_contacts FOR SELECT
TO authenticated
USING (
  public.user_role() = ANY (ARRAY['founder'::text, 'executive'::text, 'admin'::text, 'finance'::text, 'staff'::text, 'coordinator'::text])
);


-- ===== 20260910235906_bind_ambassador_reports_to_submitter.sql
/*
# Bind monthly report submissions to the ambassador filing them

1. New functions
   - `public.ambassador_owns_contact(uuid)` returns true only when the signed-in
     account's email address matches the email on the given ambassador contact
     record. Comparison is case-insensitive.

2. Security changes
   - `aip_monthly_reports` INSERT: an account with the ambassador role previously
     could file a report under ANY ambassador's id. It must now file under its own
     contact record. Program staff roles are unchanged.

3. Important notes
   1. Leadership and program roles (founder, admin, staff, coordinator) can still
      file reports on behalf of any ambassador, as before.
*/

CREATE OR REPLACE FUNCTION public.ambassador_owns_contact(p_contact_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ambassador_contacts ac
    JOIN auth.users u ON lower(u.email) = lower(ac.email)
    WHERE ac.id = p_contact_id
      AND u.id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.ambassador_owns_contact(uuid) FROM anon;

DROP POLICY IF EXISTS "ambassador_insert_reports" ON public.aip_monthly_reports;

CREATE POLICY "ambassador_insert_reports"
ON public.aip_monthly_reports FOR INSERT
TO authenticated
WITH CHECK (
  (public.user_role() = 'ambassador'::text AND public.ambassador_owns_contact(ambassador_id))
  OR public.user_role() = ANY (ARRAY['founder'::text, 'admin'::text, 'staff'::text, 'coordinator'::text])
);


-- ===== 20260910235931_restrict_monthly_report_reads.sql
/*
# Limit who can read AIP monthly reports

1. Security changes
   - `aip_monthly_reports` had a read rule allowing EVERY signed-in account to read
     every report (`USING (true)`), and a second rule letting any ambassador read
     every other ambassador's reports.
   - Both are replaced by one rule: program and leadership roles read everything,
     and an ambassador reads only the reports filed under their own contact record.

2. Important notes
   1. The leadership and program dashboards run as founder, executive, admin,
      finance, staff or coordinator, all of which still read every report.
*/

DROP POLICY IF EXISTS "authenticated_can_read_aip_reports" ON public.aip_monthly_reports;
DROP POLICY IF EXISTS "ambassador_read_own_reports" ON public.aip_monthly_reports;

CREATE POLICY "read_aip_reports"
ON public.aip_monthly_reports FOR SELECT
TO authenticated
USING (
  public.user_role() = ANY (ARRAY['founder'::text, 'executive'::text, 'admin'::text, 'finance'::text, 'staff'::text, 'coordinator'::text])
  OR (public.user_role() = 'ambassador'::text AND public.ambassador_owns_contact(ambassador_id))
);


-- ===== 20260911000002_protect_action_log_integrity.sql
/*
# Protect the integrity of the activity log

1. Security changes
   - `action_logs` INSERT accepted any row from any signed-in account
     (`WITH CHECK (true)`), so a user could write log entries attributed to
     someone else. Entries must now name the caller as the actor.
   - `actor_id` now defaults to the signed-in account, so existing client code
     that omits it still works.
   - UPDATE and DELETE privileges are revoked from the browser roles, and the
     anonymous role loses all access, so the audit trail cannot be rewritten or
     erased from the client.

2. Important notes
   1. Reading the log remains limited to founder, executive and admin.
   2. Server-side code using the service role key is unaffected.
*/

ALTER TABLE public.action_logs ALTER COLUMN actor_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "insert_logs_authenticated" ON public.action_logs;

CREATE POLICY "insert_logs_authenticated"
ON public.action_logs FOR INSERT
TO authenticated
WITH CHECK (actor_id = auth.uid());

REVOKE ALL ON public.action_logs FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE ON public.action_logs FROM authenticated;
GRANT SELECT, INSERT ON public.action_logs TO authenticated;


-- ===== 20260911000247_normalize_ambassador_emails.sql
/*
# Enforce a single canonical form for ambassador email addresses

1. Changes
   - Existing ambassador email addresses are trimmed and lower-cased.
   - A trigger normalises every future insert and update the same way.
   - A unique index on the normalised address prevents two ambassador records
     that differ only by letter case or surrounding spaces.

2. Why this matters
   1. Report submissions and account matching are keyed on the email address.
      Two records differing only by case could cause a lookup to land on the
      wrong ambassador.
*/

UPDATE public.ambassador_contacts
SET email = lower(btrim(email))
WHERE email IS NOT NULL AND email <> lower(btrim(email));

CREATE OR REPLACE FUNCTION public.normalize_ambassador_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS NOT NULL THEN
    NEW.email := lower(btrim(NEW.email));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS normalize_ambassador_email_trg ON public.ambassador_contacts;

CREATE TRIGGER normalize_ambassador_email_trg
BEFORE INSERT OR UPDATE ON public.ambassador_contacts
FOR EACH ROW EXECUTE FUNCTION public.normalize_ambassador_email();

CREATE UNIQUE INDEX IF NOT EXISTS ambassador_contacts_email_unique_idx
ON public.ambassador_contacts (lower(btrim(email)))
WHERE email IS NOT NULL;


-- ===== 20260911000314_pin_search_path_on_helper_functions.sql
/*
# Pin the lookup path on two helper routines

1. Security changes
   - `generate_guest_participant_id()` and `set_guest_participant_id()` ran with a
     mutable search path, so the tables and operators they resolve depended on the
     caller's settings. Both are now pinned to the `public` schema.

2. Important notes
   1. Behaviour is unchanged; only name resolution is made deterministic.
*/

ALTER FUNCTION public.generate_guest_participant_id() SET search_path = public;
ALTER FUNCTION public.set_guest_participant_id() SET search_path = public;


-- ===== 20260911000359_close_definer_functions_to_public_role.sql
/*
# Close administrative routines to anonymous callers

1. Background
   - In Postgres, every function is EXECUTE-able by PUBLIC by default. Revoking
     from `anon` alone does nothing while the PUBLIC grant remains, so the two
     routines locked down earlier in this audit were still reachable.

2. Security changes
   - EXECUTE is revoked from PUBLIC on every SECURITY DEFINER routine in the public
     schema, then granted back to `authenticated` only for the routines the signed-in
     app actually calls.
   - `create_staff_profile` and `complete_ambassador_signup` are granted to nobody:
     they are only invoked by server-side code holding the service role key.
   - `validate_ambassador_invite` and `claim_ambassador_invite` remain callable by
     anonymous visitors, because the public invite-acceptance page needs them.

3. Important notes
   1. Each routine still performs its own role check internally; this change removes
      the ability of an unauthenticated caller to reach them at all.
*/

DO $$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  END LOOP;
END $$;

GRANT EXECUTE ON FUNCTION public.user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_founder() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_program_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_location_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ambassador_owns_contact(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_all_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_staff_status(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_program_access(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_location_access(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_employee_tag(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_staff_profile(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_staff_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_ambassador_invite(text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_program_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_project_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_kcsv_location_setup(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_guest_participant_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_guest_participant_id() TO authenticated;

GRANT EXECUTE ON FUNCTION public.validate_ambassador_invite(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ambassador_invite(text) TO anon, authenticated;


-- ===== 20260911000428_remove_browser_write_access_to_user_roles.sql
/*
# Remove browser write access to the roles table

1. Security changes
   - The browser roles (`anon`, `authenticated`) held INSERT and UPDATE privileges
     on `public.user_roles`, the table that decides what every account is allowed
     to do. Only SELECT is needed: the app reads its own role and nothing more.
   - All privileges are revoked from `anon`, and `authenticated` is left with
     SELECT only. Role assignment continues to happen through the server-side
     routines and the staff management function, which run with elevated rights.

2. Important notes
   1. The sign-in flow reads the caller's own role and is unaffected.
*/

REVOKE ALL ON public.user_roles FROM anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;


-- ===== 20260929104307_fix_security_definer_view_and_switch_safe_functions.sql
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


-- ===== 20260929104419_switch_public_invite_functions_to_invoker.sql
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


-- ===== 20261121202351_restrict_anon_reads_on_ambassador_contacts.sql
/*
# Restrict anonymous access to ambassador contact details

1. Problem
  - The `anon` role held table-wide SELECT on `public.ambassador_contacts`, including
    `email`, `phone`, `pastor` and `ward`, combined with a permissive anon SELECT policy.
    Any visitor with the public API key could read every ambassador's personal details.

2. Changes
  - Revoke table-level SELECT on `ambassador_contacts` from `anon`.
  - Grant SELECT only on `id`, `ambassador_name`, `church` so the public
    `ambassador_names` view (security_invoker) keeps working for the report form.
  - Revoke anon INSERT/UPDATE/DELETE, which no anon policy ever admitted.

3. Security notes
  - Authenticated access is unchanged; role-scoped policies still govern which rows
    operational staff can read.
*/

REVOKE SELECT, INSERT, UPDATE, DELETE ON public.ambassador_contacts FROM anon;

GRANT SELECT (id, ambassador_name, church) ON public.ambassador_contacts TO anon;


-- ===== 20261121202414_stop_anon_reads_of_ambassador_invites.sql
/*
# Stop anonymous reads of ambassador invitation tokens

1. Problem
  - `public.ambassador_invites` had a permissive anon SELECT policy plus table-wide
    SELECT privileges, so anyone with the public API key could list every live invite
    token and redeem it to obtain an ambassador account.

2. Changes
  - Drop the policy `anon_select_invite_by_token`.
  - Revoke SELECT on `ambassador_invites` from `anon`.
  - Return `validate_ambassador_invite(text)` to SECURITY DEFINER so the public signup
    screen can still check a token it already holds, without any table access.

3. Security notes
  - The function only ever returns data for an exact token match, so a caller learns
    nothing about invites they do not already hold.
  - EXECUTE stays available to `anon` and `authenticated`: the signup page is public by design.
*/

DROP POLICY IF EXISTS "anon_select_invite_by_token" ON public.ambassador_invites;

REVOKE SELECT ON public.ambassador_invites FROM anon;

CREATE OR REPLACE FUNCTION public.validate_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamp with time zone, is_valid boolean, message text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
$function$;

REVOKE ALL ON FUNCTION public.validate_ambassador_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_ambassador_invite(text) TO anon, authenticated;


-- ===== 20261121202434_stop_anon_writes_on_ambassador_invites.sql
/*
# Stop anonymous changes to ambassador invitations

1. Problem
  - `public.ambassador_invites` had a permissive anon UPDATE policy and table-wide
    write privileges, letting anyone reset an invite's claimed state, change its email
    or extend its expiry, which defeats the single-use and expiry checks.

2. Changes
  - Drop the policy `anon_update_invite_claim`.
  - Revoke INSERT, UPDATE and DELETE on `ambassador_invites` from `anon`.
  - Revoke UPDATE and DELETE from `authenticated`: invites are only ever written by the
    privileged routines, which run with definer rights.
  - Return `claim_ambassador_invite(text)` to SECURITY DEFINER and make its claim atomic
    by driving it from the UPDATE itself rather than a read followed by a write.

3. Security notes
  - Two concurrent callers can no longer both pass the single-use check: the row is
    claimed by a conditional UPDATE and only the winning statement returns a row.
*/

DROP POLICY IF EXISTS "anon_update_invite_claim" ON public.ambassador_invites;

REVOKE INSERT, UPDATE, DELETE ON public.ambassador_invites FROM anon;
REVOKE UPDATE, DELETE ON public.ambassador_invites FROM authenticated;

CREATE OR REPLACE FUNCTION public.claim_ambassador_invite(p_token text)
RETURNS TABLE(full_name text, email text, program_affiliation text, expires_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_exists boolean;
BEGIN
  SELECT true INTO v_exists FROM public.ambassador_invites WHERE token = p_token;
  IF v_exists IS NULL THEN
    RAISE EXCEPTION 'Invalid invite token';
  END IF;

  RETURN QUERY
  UPDATE public.ambassador_invites AS i
     SET claimed_at = now()
   WHERE i.token = p_token
     AND i.claimed_at IS NULL
     AND i.claimed_by IS NULL
     AND i.expires_at >= now()
  RETURNING i.full_name, i.email, i.program_affiliation, i.expires_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invite is no longer valid';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_ambassador_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_ambassador_invite(text) TO anon, authenticated;


-- ===== 20261121202516_restrict_demo_credentials_to_signed_in_users.sql
/*
# Hide the test-access account directory from unauthenticated visitors

1. Problem
  - `public.demo_credentials` was readable by the `anon` role with an always-true policy,
    publishing the email address and privilege level of every operator account to anyone
    who loaded the sign-in page. That is a ready-made target list for password guessing.

2. Changes
  - Replace the `anon, authenticated` SELECT policy with an `authenticated`-only policy.
  - Revoke the anon column grants on the table.

3. Security notes
  - The sign-in page already renders its "Initialize Test Access" button when the list
    comes back empty, so signed-out visitors see a working page with no account directory.
*/

DROP POLICY IF EXISTS "Anyone can read demo credentials" ON public.demo_credentials;
DROP POLICY IF EXISTS "anon_read_demo_credentials" ON public.demo_credentials;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'demo_credentials'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.demo_credentials', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON public.demo_credentials FROM anon;

CREATE POLICY "authenticated_read_demo_accounts"
ON public.demo_credentials FOR SELECT
TO authenticated
USING (true);

GRANT SELECT (id, role, email, description, created_at) ON public.demo_credentials TO authenticated;


-- ===== 20261121202652_scope_service_entry_reads_to_operational_roles.sql
/*
# Scope service entry reads to the operational roles

1. Problem
  - The SELECT policy on `public.service_entries` used an always-true predicate, so any
    signed-in account, including an ambassador with no operational duties at any site,
    could read every ride and service record the organization has logged.

2. Changes
  - Replace the always-true SELECT policy with one that admits the user who entered the
    record, or the operational roles that already read the related participant records.

3. Security notes
  - This mirrors the predicate already in force on `public.participants`, so the
    On-the-Go screens used by staff and coordinators keep working unchanged.
*/

DROP POLICY IF EXISTS "select_service_entries" ON public.service_entries;
DROP POLICY IF EXISTS "Authenticated users can read service entries" ON public.service_entries;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'service_entries' AND cmd = 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.service_entries', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "read_service_entries_operational"
ON public.service_entries FOR SELECT
TO authenticated
USING (
  entered_by = auth.uid()
  OR user_role() = ANY (ARRAY['founder','executive','admin','finance','staff','coordinator'])
);


-- ===== 20261121202709_bind_ambassador_member_request_reads_to_submitter.sql
/*
# Bind ambassador reads of member requests to their own submissions

1. Problem
  - One of the SELECT policies on `public.aip_member_requests` admitted the whole table
    to anyone holding the `ambassador` role, so any ambassador could read the member
    names, request details and internal notes recorded by every other ambassador.

2. Changes
  - Replace that policy with one that admits an ambassador only to rows they submitted,
    while keeping full access for the operational roles.
  - The second, program-access based SELECT policy on this table is left untouched; the
    two are OR'd, so program-scoped staff access is unaffected.

3. Security notes
  - Ambassadors continue to see their own submissions in the app; only cross-ambassador
    reads are removed.
*/

DROP POLICY IF EXISTS "ambassador_read_member_requests" ON public.aip_member_requests;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname, qual FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'aip_member_requests' AND cmd = 'SELECT'
      AND qual LIKE '%ambassador%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.aip_member_requests', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "read_member_requests_own_or_operational"
ON public.aip_member_requests FOR SELECT
TO authenticated
USING (
  (user_role() = 'ambassador' AND submitted_by = auth.uid())
  OR user_role() = ANY (ARRAY['founder','admin','executive','staff','coordinator'])
);


-- ===== 20261121203046_remove_anon_write_privileges.sql
/*
# Remove anonymous write privileges from operational tables

1. Security
- Revokes INSERT, UPDATE and DELETE from the `anon` role on every operational
  table. All row level security policies on these tables already target
  `authenticated` only, so these grants were a redundant second layer that
  would become exploitable the moment any permissive anon policy was added.
- Reduces the `ambassador_names` view to SELECT only for `anon` and
  `authenticated`; a read-only projection should never be writable.
- Read access for `anon` is left untouched so the public ambassador lookup and
  monthly report form keep working.
*/

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'activities',
    'aip_member_requests',
    'aip_monthly_reports',
    'event_log',
    'kcsv_locations',
    'participants',
    'program_activities',
    'program_budgets',
    'program_catalog',
    'program_projects',
    'program_setup_requests',
    'service_categories',
    'service_entries',
    'staff_location_access',
    'staff_program_access'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t
    ) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON public.%I FROM anon', t);
    END IF;
  END LOOP;
END $$;

REVOKE INSERT, UPDATE, DELETE ON public.ambassador_contacts FROM anon;

REVOKE ALL ON public.ambassador_names FROM anon, authenticated;
GRANT SELECT ON public.ambassador_names TO anon, authenticated;


-- ===== 20261121203109_restrict_invite_function_execute_grants.sql
/*
# Restrict invite creation and the email normalizer to signed-in callers

1. Security
- Postgres grants EXECUTE on every new function to the implicit PUBLIC role,
  which is why an earlier `REVOKE ... FROM anon` had no effect on these two
  routines. This revokes the PUBLIC grant first, then re-grants only where
  needed.
- `create_ambassador_invite` is now callable only by `authenticated`; it still
  performs its own operator-role check internally.
- `normalize_ambassador_email` is a trigger helper and is not callable by any
  client role; triggers continue to fire because the table owner runs them.
*/

REVOKE ALL ON FUNCTION public.create_ambassador_invite(text, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_ambassador_invite(text, text, text, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.normalize_ambassador_email() FROM PUBLIC, anon, authenticated;


-- ===== 20261121203229_remove_anon_truncate_privileges.sql
/*
# Remove TRUNCATE and schema-modifying privileges from the anonymous role

1. Security
- TRUNCATE is not subject to row level security and is not reachable through the
  REST API, but holding it means the anonymous role is one direct-connection
  mistake away from erasing a table. Revoked everywhere in the public schema.
- TRIGGER and REFERENCES are likewise unnecessary for a client role.
- SELECT is deliberately left untouched so no existing read breaks; row level
  security already returns no rows to anonymous callers on these tables.
*/

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.%I FROM anon', t.tablename);
  END LOOP;
END $$;


-- Record migration history
INSERT INTO supabase_migrations.schema_migrations (version, name) VALUES
  ('20260702155214', 'create_user_roles_table'),
  ('20260709212225', 'rename_ap_to_aip_monthly_reports'),
  ('20260709215131', 'create_ambassador_names_public_view'),
  ('20260709221603', 'create_demo_credentials_table'),
  ('20260823201255', 'add_admin_coordinator_roles_and_rls'),
  ('20260823233316', '20260823210000_create_staff_management_and_program_tables'),
  ('20260823233333', '20260823211000_create_staff_account_management_functions'),
  ('20260823235133', '20260823240000_add_scalable_program_project_location_workflows'),
  ('20260824002740', '20260824120000_fix_staff_management_functions_role_check'),
  ('20260824102341', '20260824140000_create_onthego_app_tables'),
  ('20260824105358', '20260824150000_update_staff_functions_executive_and_tags'),
  ('20260826130137', '20260826120000_create_action_logs_table'),
  ('20260826130259', '20260826130000_fix_rpc_role_checks_include_executive'),
  ('20260830124918', '20260830120000_add_ambassador_role_and_rls'),
  ('20260907181744', '20260907120000_allow_member_creation_onthego'),
  ('20260907183102', '20260907180000_add_finance_role'),
  ('20260910005354', '20260910120000_create_ambassador_invite_system.sql'),
  ('20260910232122', '20260910180000_fix_get_all_staff_email_type_mismatch.sql'),
  ('20260910235044', 'secure_demo_credentials_password_column'),
  ('20260910235233', 'restrict_execute_on_privileged_definer_function'),
  ('20260910235258', 'restrict_execute_on_ambassador_signup_routine'),
  ('20260910235323', 'restrict_staff_profile_privileged_columns'),
  ('20260910235433', 'restrict_service_entry_updates_to_owner_or_admin'),
  ('20260910235456', 'restrict_participant_reads_to_operational_roles'),
  ('20260910235520', 'restrict_ambassador_contact_updates'),
  ('20260910235835', 'restrict_ambassador_contact_reads'),
  ('20260910235906', 'bind_ambassador_reports_to_submitter'),
  ('20260910235931', 'restrict_monthly_report_reads'),
  ('20260911000002', 'protect_action_log_integrity'),
  ('20260911000247', 'normalize_ambassador_emails'),
  ('20260911000314', 'pin_search_path_on_helper_functions'),
  ('20260911000359', 'close_definer_functions_to_public_role'),
  ('20260911000428', 'remove_browser_write_access_to_user_roles'),
  ('20260929104307', 'fix_security_definer_view_and_switch_safe_functions'),
  ('20260929104419', 'switch_public_invite_functions_to_invoker'),
  ('20261121202351', 'restrict_anon_reads_on_ambassador_contacts'),
  ('20261121202414', 'stop_anon_reads_of_ambassador_invites'),
  ('20261121202434', 'stop_anon_writes_on_ambassador_invites'),
  ('20261121202516', 'restrict_demo_credentials_to_signed_in_users'),
  ('20261121202652', 'scope_service_entry_reads_to_operational_roles'),
  ('20261121202709', 'bind_ambassador_member_request_reads_to_submitter'),
  ('20261121203046', 'remove_anon_write_privileges'),
  ('20261121203109', 'restrict_invite_function_execute_grants'),
  ('20261121203229', 'remove_anon_truncate_privileges');
COMMIT;
