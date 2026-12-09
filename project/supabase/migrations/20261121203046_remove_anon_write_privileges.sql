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
