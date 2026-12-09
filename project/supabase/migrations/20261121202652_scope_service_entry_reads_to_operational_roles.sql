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
