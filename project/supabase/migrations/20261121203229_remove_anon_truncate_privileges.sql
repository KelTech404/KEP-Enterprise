/*
# Remove TRUNCATE and schema-modifying privileges from the anonymous role

1. Security
- TRUNCATE is not subject to row level security and is not reachable through the
  REST API, but holding it means the anonymous role is one direct-connection
  mistake away from erasing a table. Revoked everywhere in the public schema.
- TRIGGER and REFERENCES are likewise unnecessary for a client role.
- SELECT is deliberately left untouched so no existing read breaks; row level
  security already returns no rows to anonymous callers on these tables.
*/

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.%I FROM anon', t.tablename);
  END LOOP;
END $$;
