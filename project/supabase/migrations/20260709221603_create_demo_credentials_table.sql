/*
# Create demo_credentials table

## Purpose
Stores test account credentials (email + generated password) that are
displayed on the login page for testers. Credentials are populated by the
`setup-demo-users` Edge Function, which creates the actual Supabase Auth
accounts. This table is intentionally publicly readable so the login page
(unauthenticated) can show testers which accounts to use.

## New Tables
- `demo_credentials`
  - `id` (uuid, primary key)
  - `role` (text, unique) — 'staff' or 'founder'; one row per role
  - `email` (text) — the login email for this test account
  - `password` (text) — plaintext password intentionally stored for display
  - `description` (text) — human-readable description shown on login page
  - `created_at` (timestamptz)

## Security
- RLS enabled.
- Anon + authenticated users may SELECT (needed so the unauthenticated login
  page can display the test accounts).
- INSERT / UPDATE / DELETE are service-role-only (no client-side policies),
  meaning only the Edge Function (running with the service role key) can
  write to this table.

## Important Notes
1. This table is FOR TESTING ONLY. It should be removed before any
   production deployment that handles real user data.
2. Passwords are stored in plaintext on purpose — this is a demo/testing
   convenience table, not a production auth table.
3. The unique constraint on `role` ensures upserts are idempotent.
*/

CREATE TABLE IF NOT EXISTS demo_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL UNIQUE CHECK (role IN ('staff', 'founder')),
  email text NOT NULL,
  password text NOT NULL,
  description text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE demo_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_demo_credentials" ON demo_credentials;
CREATE POLICY "public_read_demo_credentials" ON demo_credentials
  FOR SELECT TO anon, authenticated USING (true);
