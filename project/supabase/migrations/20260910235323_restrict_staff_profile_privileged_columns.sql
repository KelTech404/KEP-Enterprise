/*
# Stop users from granting themselves privileged profile flags

1. Security changes
   - `staff_profiles`: the browser previously held INSERT on every column, and the
     insert rule only checked that the row belonged to the caller. A signed-in user
     with no profile row could therefore insert their own row with
     `admin_tag = true`, `on_the_go_tag = true` and `is_active = true`.
     INSERT is now granted only on the columns a person legitimately supplies about
     themselves: `user_id`, `full_name`, `phone`, `program_affiliation`.
   - SELECT and UPDATE privileges for `authenticated` are re-granted exactly as
     before (UPDATE stays limited to `full_name`, `phone`, `program_affiliation`).
   - All privileges are revoked from `anon`, which has no policy on this table and
     therefore never read or wrote it.

2. Important notes
   1. Privileged flags (`admin_tag`, `on_the_go_tag`, `is_active`) remain settable
      only through the owner-rights routines that check the caller's role.
   2. The `service_role` is unaffected, so employee creation continues to work.
*/

REVOKE ALL ON public.staff_profiles FROM anon, authenticated;

GRANT SELECT ON public.staff_profiles TO authenticated;
GRANT INSERT (user_id, full_name, phone, program_affiliation) ON public.staff_profiles TO authenticated;
GRANT UPDATE (full_name, phone, program_affiliation) ON public.staff_profiles TO authenticated;
