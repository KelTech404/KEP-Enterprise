/*
# Allow Member Profile Creation in On-the-Go App

## Purpose
The On-the-Go app previously only allowed creating 'guest' participants. Users need to
create 'member' profiles so they can select members from a dropdown list when submitting
transportation, event, and activity forms.

## Changes

### 1. Modified RLS Policy on `participants`
- The existing INSERT policy restricted `participant_type` to `'guest'` only.
- Updated to allow both `'guest'` and `'member'` types so authenticated users can
  create member profiles from the On-the-Go app.

### 2. Updated Trigger
- The `set_guest_participant_id` trigger previously only auto-generated a
  `guest_participant_id` for `'guest'` type participants. This remains the same —
  member records do not get a GP- ID. No trigger change needed.

### 3. No New Tables or Columns
- This migration only modifies the INSERT policy on the existing `participants` table.
- No data is lost or altered.

## Security
- RLS remains enabled on `participants`.
- Only authenticated users can insert.
- `created_by` must equal `auth.uid()`.
- `participant_type` must be either `'guest'` or `'member'`.
*/

-- Drop the old insert policy that only allowed guest creation
DROP POLICY IF EXISTS "insert_participants" ON participants;

-- New insert policy: allow both guest and member creation
CREATE POLICY "insert_participants" ON participants FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = created_by
    AND participant_type IN ('guest', 'member')
  );
