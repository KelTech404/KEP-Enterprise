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
