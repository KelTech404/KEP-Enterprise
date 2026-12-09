/*
# Protect the integrity of the activity log

1. Security changes
   - `action_logs` INSERT accepted any row from any signed-in account
     (`WITH CHECK (true)`), so a user could write log entries attributed to
     someone else. Entries must now name the caller as the actor.
   - `actor_id` now defaults to the signed-in account, so existing client code
     that omits it still works.
   - UPDATE and DELETE privileges are revoked from the browser roles, and the
     anonymous role loses all access, so the audit trail cannot be rewritten or
     erased from the client.

2. Important notes
   1. Reading the log remains limited to founder, executive and admin.
   2. Server-side code using the service role key is unaffected.
*/

ALTER TABLE public.action_logs ALTER COLUMN actor_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "insert_logs_authenticated" ON public.action_logs;

CREATE POLICY "insert_logs_authenticated"
ON public.action_logs FOR INSERT
TO authenticated
WITH CHECK (actor_id = auth.uid());

REVOKE ALL ON public.action_logs FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE ON public.action_logs FROM authenticated;
GRANT SELECT, INSERT ON public.action_logs TO authenticated;
