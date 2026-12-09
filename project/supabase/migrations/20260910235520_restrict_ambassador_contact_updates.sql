/*
# Stop ambassadors from editing other ambassadors' records

1. Security changes
   - `ambassador_contacts`: the rule named "ambassador_update_own_contact" allowed
     any account with the ambassador role to update ANY ambassador row, because the
     predicate checked only the caller's role and never tied the row to the caller.
     The table has no owner column, so the rule cannot be narrowed to "own row"; it
     is removed.
   - Updating ambassador contact records now requires the founder or admin role,
     which the remaining rule "founder_admin_update_ambassadors" already enforces.

2. Important notes
   1. Ambassadors can still submit their monthly reports; only editing the contact
      record itself is now restricted to administrators.
*/

DROP POLICY IF EXISTS "ambassador_update_own_contact" ON public.ambassador_contacts;
