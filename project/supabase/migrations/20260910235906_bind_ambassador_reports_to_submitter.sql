/*
# Bind monthly report submissions to the ambassador filing them

1. New functions
   - `public.ambassador_owns_contact(uuid)` returns true only when the signed-in
     account's email address matches the email on the given ambassador contact
     record. Comparison is case-insensitive.

2. Security changes
   - `aip_monthly_reports` INSERT: an account with the ambassador role previously
     could file a report under ANY ambassador's id. It must now file under its own
     contact record. Program staff roles are unchanged.

3. Important notes
   1. Leadership and program roles (founder, admin, staff, coordinator) can still
      file reports on behalf of any ambassador, as before.
*/

CREATE OR REPLACE FUNCTION public.ambassador_owns_contact(p_contact_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ambassador_contacts ac
    JOIN auth.users u ON lower(u.email) = lower(ac.email)
    WHERE ac.id = p_contact_id
      AND u.id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.ambassador_owns_contact(uuid) FROM anon;

DROP POLICY IF EXISTS "ambassador_insert_reports" ON public.aip_monthly_reports;

CREATE POLICY "ambassador_insert_reports"
ON public.aip_monthly_reports FOR INSERT
TO authenticated
WITH CHECK (
  (public.user_role() = 'ambassador'::text AND public.ambassador_owns_contact(ambassador_id))
  OR public.user_role() = ANY (ARRAY['founder'::text, 'admin'::text, 'staff'::text, 'coordinator'::text])
);
