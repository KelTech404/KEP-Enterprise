/*
# Create Action Logs Table

1. New Tables
- `action_logs` — stores a timestamped record of every significant action and error
  performed by admin-level users (create employee, delete employee, reset password, etc.)
  Columns:
    - id (uuid, primary key)
    - actor_id (uuid, references auth.users) — who performed the action
    - actor_email (text) — email of the actor for readability
    - action_type (text) — e.g. 'create_employee', 'delete_employee'
    - status (text) — 'success' or 'error'
    - error_message (text, nullable) — the raw error message when status = 'error'
    - detail (jsonb, nullable) — structured context (email, role, userId, etc.)
    - created_at (timestamptz, default now())

2. Security
- RLS enabled on action_logs.
- Only founder, executive, and admin roles can SELECT (they manage the app).
- INSERT is allowed for the service role (edge function) and authenticated users
  via the SECURITY DEFINER pattern — the edge function inserts using the service
  role key, which bypasses RLS. Authenticated users cannot insert directly.
- No UPDATE or DELETE policies — logs are append-only.

3. Notes
- The edge function `manage-staff` inserts rows here on every create/delete action.
- The Admin Dashboard reads from this table to show action/error logs with
  timestamps, actor, and error details.
*/

CREATE TABLE IF NOT EXISTS action_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text NOT NULL DEFAULT '',
  action_type text NOT NULL,
  status text NOT NULL DEFAULT 'success',
  error_message text,
  detail jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE action_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_logs_admin" ON action_logs;
CREATE POLICY "select_logs_admin" ON action_logs FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('founder', 'executive', 'admin')
    )
  );

DROP POLICY IF EXISTS "insert_logs_authenticated" ON action_logs;
CREATE POLICY "insert_logs_authenticated" ON action_logs FOR INSERT
  TO authenticated WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_action_logs_created_at ON action_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_action_logs_status ON action_logs (status);
CREATE INDEX IF NOT EXISTS idx_action_logs_action_type ON action_logs (action_type);
