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
