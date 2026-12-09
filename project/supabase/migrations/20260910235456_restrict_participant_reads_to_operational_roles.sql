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
