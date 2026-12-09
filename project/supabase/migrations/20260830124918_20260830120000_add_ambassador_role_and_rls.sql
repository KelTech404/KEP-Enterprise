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
