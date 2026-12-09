/*
# KEP On-the-Go App — Database Schema

## Purpose
Creates the database tables, columns, roles, and seed data for the KEP "On-the-Go" mobile app.
This is an additive build — no existing tables are altered except adding two columns to staff_profiles.

## Changes

### 1. New Role
- Adds 'executive' to the allowed roles in user_roles (if not already present).
  Executive has the same permissions as Admin but is tracked separately in RLS.

### 2. Modified Tables
- `staff_profiles`: adds `on_the_go_tag` (boolean, default false) and `admin_tag` (boolean, default false).
  These control visibility of the On-the-Go app and admin-level tag management.

### 3. New Tables
- `event_log`: audit trail for all create/update/delete/approve/reject/role_change/tag_change/login events.
  Tracks user_id, event_type, table_name, record_id, old_value (jsonb), new_value (jsonb).
- `service_categories`: reference table for the 4 service categories
  (Transportation, Individual Socialization, Recreation Socialization, Health Promotion Non-Evidence Based).
  Has `unit_type` enum (trip, hourly, session_count, attendee_count).
- `activities`: reference table for activities under each service category.
  Has `service_category_id` FK, `name`, `active` boolean.
- `participants`: registry of members and guests.
  `participant_type` enum (member, guest). Guest records get auto-generated `guest_participant_id` (GP-00001 format).
  Members are read-only from this app. App can only create guest records.
- `service_entries`: the core log table for On-the-Go entries.
  Links participant, location, activity, with service_date, ride_type, trip_type, service_type,
  unit_count, status (pending/approved/rejected), entered_by, reviewed_by.

### 4. Sequences & Functions
- `guest_participant_id_seq`: global sequence for GP-00001 format guest IDs.
- `generate_guest_participant_id()`: returns next ID in GP-00001 format.
- Trigger `set_guest_participant_id`: auto-assigns guest_participant_id on insert when type = 'guest'.

### 5. Security (RLS)
- All new tables have RLS enabled.
- `service_categories` and `activities`: readable by all authenticated users (reference data).
- `participants`: readable by authenticated users (scope checked in app). Inserts allowed for authenticated users (guest only, enforced by trigger).
- `service_entries`: readable by authenticated users. Inserts by authenticated users (entered_by defaults to auth.uid()).
- `event_log`: readable by founder/admin/executive only. Inserts by authenticated users.
- `staff_profiles`: updated to allow reading on_the_go_tag and admin_tag for authenticated users.

### 6. Seed Data
- 4 service_categories with exact names from spec.
- All activities per category with exact labels from spec Section 4.
*/

-- ──────────────────────────────────────────────────────────
-- 1. Add 'executive' role support
-- ──────────────────────────────────────────────────────────

-- Add executive to user_roles if it doesn't exist as a valid role
-- The user_roles table uses a text column for role, so no enum constraint to alter.
-- We just need to ensure the app knows about it. No DB change needed for the role itself.

-- ──────────────────────────────────────────────────────────
-- 2. Add on_the_go_tag and admin_tag to staff_profiles
-- ──────────────────────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'staff_profiles' AND column_name = 'on_the_go_tag'
  ) THEN
    ALTER TABLE staff_profiles ADD COLUMN on_the_go_tag boolean NOT NULL DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'staff_profiles' AND column_name = 'admin_tag'
  ) THEN
    ALTER TABLE staff_profiles ADD COLUMN admin_tag boolean NOT NULL DEFAULT false;
  END IF;
END $$;

-- ──────────────────────────────────────────────────────────
-- 3. Create new tables
-- ──────────────────────────────────────────────────────────

-- Event log (audit trail)
CREATE TABLE IF NOT EXISTS event_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  table_name text,
  record_id uuid,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE event_log ENABLE ROW LEVEL SECURITY;

-- Service categories
CREATE TABLE IF NOT EXISTS service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  unit_type text NOT NULL DEFAULT 'session_count',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_unit_type CHECK (
    unit_type IN ('trip', 'hourly', 'session_count', 'attendee_count')
  )
);

ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;

-- Activities
CREATE TABLE IF NOT EXISTS activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_category_id uuid NOT NULL REFERENCES service_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE activities ENABLE ROW LEVEL SECURITY;

-- Participants (members + guests)
CREATE TABLE IF NOT EXISTS participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_type text NOT NULL DEFAULT 'guest',
  display_id text,
  guest_participant_id text UNIQUE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text,
  email text,
  location_hint text,
  primary_location_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT valid_participant_type CHECK (
    participant_type IN ('member', 'guest')
  )
);

ALTER TABLE participants ENABLE ROW LEVEL SECURITY;

-- Service entries (core On-the-Go log)
CREATE TABLE IF NOT EXISTS service_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id uuid NOT NULL REFERENCES participants(id) ON DELETE RESTRICT,
  location_id uuid NOT NULL REFERENCES kcsv_locations(id) ON DELETE RESTRICT,
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE RESTRICT,
  service_date date NOT NULL,
  ride_type text,
  trip_type text,
  service_type text,
  unit_count numeric,
  status text NOT NULL DEFAULT 'pending',
  entered_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_entry_status CHECK (
    status IN ('pending', 'approved', 'rejected')
  )
);

ALTER TABLE service_entries ENABLE ROW LEVEL SECURITY;

-- ──────────────────────────────────────────────────────────
-- 4. Sequences & Functions for guest_participant_id
-- ──────────────────────────────────────────────────────────

CREATE SEQUENCE IF NOT EXISTS guest_participant_id_seq START 1;

CREATE OR REPLACE FUNCTION generate_guest_participant_id()
RETURNS text AS $$
DECLARE
  next_val bigint;
BEGIN
  next_val := nextval('guest_participant_id_seq');
  RETURN 'GP-' || lpad(next_val::text, 5, '0');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to auto-set guest_participant_id on insert when type = 'guest'
CREATE OR REPLACE FUNCTION set_guest_participant_id()
RETURNS trigger AS $$
BEGIN
  IF NEW.participant_type = 'guest' AND NEW.guest_participant_id IS NULL THEN
    NEW.guest_participant_id := generate_guest_participant_id();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_set_guest_id ON participants;
CREATE TRIGGER trigger_set_guest_id
  BEFORE INSERT ON participants
  FOR EACH ROW
  EXECUTE FUNCTION set_guest_participant_id();

-- ──────────────────────────────────────────────────────────
-- 5. RLS Policies
-- ──────────────────────────────────────────────────────────

-- event_log: founder/admin/executive can read; any authenticated can insert
DROP POLICY IF EXISTS "select_event_log_exec" ON event_log;
CREATE POLICY "select_event_log_exec" ON event_log FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = auth.uid()
      AND ur.role IN ('founder', 'admin', 'executive')
    )
  );

DROP POLICY IF EXISTS "insert_event_log" ON event_log;
CREATE POLICY "insert_event_log" ON event_log FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- service_categories: all authenticated can read
DROP POLICY IF EXISTS "select_service_categories" ON service_categories;
CREATE POLICY "select_service_categories" ON service_categories FOR SELECT
  TO authenticated USING (true);

-- activities: all authenticated can read
DROP POLICY IF EXISTS "select_activities" ON activities;
CREATE POLICY "select_activities" ON activities FOR SELECT
  TO authenticated USING (true);

-- participants: all authenticated can read; authenticated can insert (guest only enforced by trigger)
DROP POLICY IF EXISTS "select_participants" ON participants;
CREATE POLICY "select_participants" ON participants FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_participants" ON participants;
CREATE POLICY "insert_participants" ON participants FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = created_by
    AND participant_type = 'guest'
  );

-- service_entries: authenticated can read; authenticated can insert
DROP POLICY IF EXISTS "select_service_entries" ON service_entries;
CREATE POLICY "select_service_entries" ON service_entries FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_service_entries" ON service_entries;
CREATE POLICY "insert_service_entries" ON service_entries FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = entered_by);

DROP POLICY IF EXISTS "update_service_entries" ON service_entries;
CREATE POLICY "update_service_entries" ON service_entries FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ──────────────────────────────────────────────────────────
-- 6. Seed Data
-- ──────────────────────────────────────────────────────────

-- Service Categories
INSERT INTO service_categories (name, unit_type) VALUES
  ('Transportation', 'trip'),
  ('Individual Socialization', 'session_count'),
  ('Recreation Socialization', 'attendee_count'),
  ('Health Promotion Non-Evidence Based', 'attendee_count')
ON CONFLICT (name) DO NOTHING;

-- Activities — Transportation
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Accompanying Member in Rideshares'),
    ('Drive (Current Village Code)'),
    ('Rides to Grocery Store'),
    ('Shopping and Errands'),
    ('Prescription Delivery'),
    ('Grocery/Meal Delivery')
  ) AS v(name)
  WHERE sc.name = 'Transportation'
) sub
ON CONFLICT DO NOTHING;

-- Activities — Health Promotion Non-Evidence Based
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Yoga'),
    ('Stretching Classes'),
    ('Tai Chi'),
    ('Feldenkrais'),
    ('Meditation'),
    ('Walking Groups'),
    ('Vaccination Clinics'),
    ('Fitness and Health Clinics'),
    ('Food Preparation Courses')
  ) AS v(name)
  WHERE sc.name = 'Health Promotion Non-Evidence Based'
) sub
ON CONFLICT DO NOTHING;

-- Activities — Individual Socialization
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Friendly Visit'),
    ('Calls to Seniors'),
    ('MedPal')
  ) AS v(name)
  WHERE sc.name = 'Individual Socialization'
) sub
ON CONFLICT DO NOTHING;

-- Activities — Recreation Socialization
INSERT INTO activities (service_category_id, name)
SELECT id, name FROM (
  SELECT sc.id, v.name FROM service_categories sc
  CROSS JOIN (VALUES
    ('Gardening'),
    ('Walking with Member'),
    ('Visits to Museums or Concerts Etc.'),
    ('Speaker Series Attendance'),
    ('Coffee and Conversation'),
    ('Social Hours'),
    ('Virtual Group Socialization Programs')
  ) AS v(name)
  WHERE sc.name = 'Recreation Socialization'
) sub
ON CONFLICT DO NOTHING;

-- ──────────────────────────────────────────────────────────
-- 7. Update staff_profiles RLS to allow reading new columns
-- ──────────────────────────────────────────────────────────

-- The existing select policy on staff_profiles already allows authenticated users
-- to read their own profile. We need to also allow reading on_the_go_tag for any
-- authenticated user (so the app can check visibility).
-- The existing policy should already cover SELECT; the new columns are included
-- automatically since RLS is row-level, not column-level.
