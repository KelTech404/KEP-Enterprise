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
