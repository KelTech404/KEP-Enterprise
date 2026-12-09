/*
# Hide the test-access account directory from unauthenticated visitors

1. Problem
  - `public.demo_credentials` was readable by the `anon` role with an always-true policy,
    publishing the email address and privilege level of every operator account to anyone
    who loaded the sign-in page. That is a ready-made target list for password guessing.

2. Changes
  - Replace the `anon, authenticated` SELECT policy with an `authenticated`-only policy.
  - Revoke the anon column grants on the table.

3. Security notes
  - The sign-in page already renders its "Initialize Test Access" button when the list
    comes back empty, so signed-out visitors see a working page with no account directory.
*/

DROP POLICY IF EXISTS "Anyone can read demo credentials" ON public.demo_credentials;
DROP POLICY IF EXISTS "anon_read_demo_credentials" ON public.demo_credentials;

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'demo_credentials'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.demo_credentials', pol.policyname);
  END LOOP;
END $$;

REVOKE ALL ON public.demo_credentials FROM anon;

CREATE POLICY "authenticated_read_demo_accounts"
ON public.demo_credentials FOR SELECT
TO authenticated
USING (true);

GRANT SELECT (id, role, email, description, created_at) ON public.demo_credentials TO authenticated;
