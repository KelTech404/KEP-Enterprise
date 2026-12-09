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
