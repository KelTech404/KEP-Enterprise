/*
# Restrict anonymous access to ambassador contact details

1. Problem
  - The `anon` role held table-wide SELECT on `public.ambassador_contacts`, including
    `email`, `phone`, `pastor` and `ward`, combined with a permissive anon SELECT policy.
    Any visitor with the public API key could read every ambassador's personal details.

2. Changes
  - Revoke table-level SELECT on `ambassador_contacts` from `anon`.
  - Grant SELECT only on `id`, `ambassador_name`, `church` so the public
    `ambassador_names` view (security_invoker) keeps working for the report form.
  - Revoke anon INSERT/UPDATE/DELETE, which no anon policy ever admitted.

3. Security notes
  - Authenticated access is unchanged; role-scoped policies still govern which rows
    operational staff can read.
*/

REVOKE SELECT, INSERT, UPDATE, DELETE ON public.ambassador_contacts FROM anon;

GRANT SELECT (id, ambassador_name, church) ON public.ambassador_contacts TO anon;
