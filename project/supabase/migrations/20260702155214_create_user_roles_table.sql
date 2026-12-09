/*
# Create user_roles table

## Summary
Adds role-based access control so the Founder/Executive can be assigned
an "executive" role and all other staff default to "staff".

## New Tables
- `user_roles`
  - `id` (uuid, primary key)
  - `user_id` (uuid, FK → auth.users, unique) — one role per user
  - `role` (text, constrained to 'founder' | 'staff') — the access level
  - `created_at` (timestamptz)

## Security
- RLS enabled.
- Authenticated users may SELECT only their own role row.
- INSERT/UPDATE/DELETE are admin-only (handled via Supabase dashboard or
  service role; no client-side mutation policies are created here).

## Notes
1. Role assignment is done manually in the Supabase dashboard (or via a
   service-role migration seed). The app reads roles but never writes them.
2. If a user has no row in this table the app defaults to "staff" access.
3. The 'founder' role surfaces the Executive Dashboard with org-wide metrics.
   The 'staff' role surfaces the operational Staff Dashboard.
*/

CREATE TABLE IF NOT EXISTS user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('founder', 'staff')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_read_own_role" ON user_roles;
CREATE POLICY "users_read_own_role" ON user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);
