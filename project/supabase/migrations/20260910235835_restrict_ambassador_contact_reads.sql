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
