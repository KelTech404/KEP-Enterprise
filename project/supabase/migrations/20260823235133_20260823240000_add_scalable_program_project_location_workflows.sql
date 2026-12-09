/*
# Scalable program, project, and KCSV location configuration

This is metadata-driven by design. Adding a program, project, or KCSV location creates
configuration records that drive forms and dashboard cards; it does not create ad hoc
tables or executable database objects from user input.
*/

CREATE TABLE IF NOT EXISTS program_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  short_name text NOT NULL,
  description text,
  program_type text NOT NULL DEFAULT 'program' CHECK (program_type IN ('program','project')),
  parent_program_slug text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','phase2')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS program_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_slug text NOT NULL REFERENCES program_catalog(slug) ON UPDATE CASCADE,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS kcsv_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  abbreviation text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS program_setup_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type text NOT NULL CHECK (request_type IN ('program','project','kcsv_location')),
  request_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','rejected')),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE program_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE program_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE kcsv_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE program_setup_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "catalog_read_authenticated" ON program_catalog;
CREATE POLICY "catalog_read_authenticated" ON program_catalog FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "catalog_admin_insert" ON program_catalog;
CREATE POLICY "catalog_admin_insert" ON program_catalog FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "catalog_admin_update" ON program_catalog;
CREATE POLICY "catalog_admin_update" ON program_catalog FOR UPDATE TO authenticated USING (user_role() IN ('founder','admin')) WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "catalog_admin_delete" ON program_catalog;
CREATE POLICY "catalog_admin_delete" ON program_catalog FOR DELETE TO authenticated USING (user_role() IN ('founder','admin'));

DROP POLICY IF EXISTS "projects_read_authenticated" ON program_projects;
CREATE POLICY "projects_read_authenticated" ON program_projects FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "projects_admin_insert" ON program_projects;
CREATE POLICY "projects_admin_insert" ON program_projects FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "projects_admin_update" ON program_projects;
CREATE POLICY "projects_admin_update" ON program_projects FOR UPDATE TO authenticated USING (user_role() IN ('founder','admin')) WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "projects_admin_delete" ON program_projects;
CREATE POLICY "projects_admin_delete" ON program_projects FOR DELETE TO authenticated USING (user_role() IN ('founder','admin'));

DROP POLICY IF EXISTS "locations_read_authenticated" ON kcsv_locations;
CREATE POLICY "locations_read_authenticated" ON kcsv_locations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "locations_admin_insert" ON kcsv_locations;
CREATE POLICY "locations_admin_insert" ON kcsv_locations FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "locations_admin_update" ON kcsv_locations;
CREATE POLICY "locations_admin_update" ON kcsv_locations FOR UPDATE TO authenticated USING (user_role() IN ('founder','admin')) WITH CHECK (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "locations_admin_delete" ON kcsv_locations;
CREATE POLICY "locations_admin_delete" ON kcsv_locations FOR DELETE TO authenticated USING (user_role() IN ('founder','admin'));

DROP POLICY IF EXISTS "setup_requests_admin_read" ON program_setup_requests;
CREATE POLICY "setup_requests_admin_read" ON program_setup_requests FOR SELECT TO authenticated USING (user_role() IN ('founder','admin'));
DROP POLICY IF EXISTS "setup_requests_admin_insert" ON program_setup_requests;
CREATE POLICY "setup_requests_admin_insert" ON program_setup_requests FOR INSERT TO authenticated WITH CHECK (user_role() IN ('founder','admin'));

CREATE INDEX IF NOT EXISTS idx_program_projects_program ON program_projects(program_slug);
CREATE INDEX IF NOT EXISTS idx_kcsv_locations_status ON kcsv_locations(status);

-- Seed the current AIP/KCSV program catalog and exact KCSV labels.
INSERT INTO program_catalog (slug, name, short_name, description, program_type, status)
VALUES
  ('aip', 'Age In Place (AIP)', 'AIP', 'Ambassador program connecting seniors with vital community resources and support services.', 'program', 'active'),
  ('kcsv', 'KCSV Community Village', 'KCSV', 'Community Village network serving three locations with localized support and wellness initiatives.', 'program', 'active')
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  description = EXCLUDED.description,
  status = EXCLUDED.status,
  updated_at = now();

INSERT INTO kcsv_locations (slug, name, abbreviation, description, status)
VALUES
  ('kcsv-ch', 'KCSV – Congress Heights', 'KCSV-CH', 'KCSV Community Village location serving Congress Heights.', 'active'),
  ('kcsv-garfield', 'KCSV – Garfield', 'KCSV-GARFIELD', 'KCSV Community Village location serving Garfield.', 'active'),
  ('kcsv-kh', 'KCSV – Knox Hill', 'KCSV-KH', 'KCSV Community Village location serving Knox Hill.', 'active')
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  abbreviation = EXCLUDED.abbreviation,
  description = EXCLUDED.description,
  status = EXCLUDED.status,
  updated_at = now();

-- Keep existing activity/report rows usable while the catalog becomes the source of truth.
ALTER TABLE program_activities DROP CONSTRAINT IF EXISTS program_activities_program_check;
ALTER TABLE program_activities DROP CONSTRAINT IF EXISTS program_activities_location_check;
ALTER TABLE program_budgets DROP CONSTRAINT IF EXISTS program_budgets_program_check;
ALTER TABLE program_budgets DROP CONSTRAINT IF EXISTS program_budgets_location_check;

CREATE OR REPLACE FUNCTION create_program_setup(
  p_slug text,
  p_name text,
  p_short_name text,
  p_description text DEFAULT NULL
)
RETURNS program_catalog
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE result program_catalog;
BEGIN
  IF user_role() NOT IN ('founder','admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid slug'; END IF;
  INSERT INTO program_catalog (slug, name, short_name, description, program_type, created_by)
  VALUES (p_slug, p_name, p_short_name, p_description, 'program', auth.uid())
  RETURNING * INTO result;
  INSERT INTO program_setup_requests (request_type, request_data, created_by)
  VALUES ('program', jsonb_build_object('slug', p_slug, 'name', p_name, 'short_name', p_short_name), auth.uid());
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION create_project_setup(
  p_program_slug text,
  p_slug text,
  p_name text,
  p_description text DEFAULT NULL
)
RETURNS program_projects
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE result program_projects;
BEGIN
  IF user_role() NOT IN ('founder','admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF NOT EXISTS (SELECT 1 FROM program_catalog WHERE slug = p_program_slug AND status <> 'inactive') THEN RAISE EXCEPTION 'Program not found'; END IF;
  IF p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid slug'; END IF;
  INSERT INTO program_projects (program_slug, slug, name, description, created_by)
  VALUES (p_program_slug, p_slug, p_name, p_description, auth.uid())
  RETURNING * INTO result;
  INSERT INTO program_setup_requests (request_type, request_data, created_by)
  VALUES ('project', jsonb_build_object('program_slug', p_program_slug, 'slug', p_slug, 'name', p_name), auth.uid());
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION create_kcsv_location_setup(
  p_slug text,
  p_name text,
  p_abbreviation text,
  p_description text DEFAULT NULL
)
RETURNS kcsv_locations
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE result kcsv_locations;
BEGIN
  IF user_role() NOT IN ('founder','admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_slug !~ '^kcsv-[a-z0-9]+(?:-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Invalid KCSV location slug'; END IF;
  INSERT INTO kcsv_locations (slug, name, abbreviation, description, created_by)
  VALUES (p_slug, p_name, p_abbreviation, p_description, auth.uid())
  RETURNING * INTO result;
  INSERT INTO program_setup_requests (request_type, request_data, created_by)
  VALUES ('kcsv_location', jsonb_build_object('slug', p_slug, 'name', p_name, 'abbreviation', p_abbreviation), auth.uid());
  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_program_setup FROM anon;
REVOKE EXECUTE ON FUNCTION create_project_setup FROM anon;
REVOKE EXECUTE ON FUNCTION create_kcsv_location_setup FROM anon;
GRANT EXECUTE ON FUNCTION create_program_setup TO authenticated;
GRANT EXECUTE ON FUNCTION create_project_setup TO authenticated;
GRANT EXECUTE ON FUNCTION create_kcsv_location_setup TO authenticated;
