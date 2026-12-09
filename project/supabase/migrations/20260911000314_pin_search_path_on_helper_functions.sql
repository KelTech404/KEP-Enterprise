/*
# Pin the lookup path on two helper routines

1. Security changes
   - `generate_guest_participant_id()` and `set_guest_participant_id()` ran with a
     mutable search path, so the tables and operators they resolve depended on the
     caller's settings. Both are now pinned to the `public` schema.

2. Important notes
   1. Behaviour is unchanged; only name resolution is made deterministic.
*/

ALTER FUNCTION public.generate_guest_participant_id() SET search_path = public;
ALTER FUNCTION public.set_guest_participant_id() SET search_path = public;
