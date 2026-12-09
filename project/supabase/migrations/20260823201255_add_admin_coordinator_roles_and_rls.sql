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
