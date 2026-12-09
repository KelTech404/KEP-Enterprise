-- Minimal public view for ambassador dropdown on the public form.
-- Exposes only id, ambassador_name, and church — no PII (no email, phone, pastor, ward).
-- Anon role can SELECT from this view; ambassador_contacts remains fully locked.
CREATE OR REPLACE VIEW ambassador_names AS
  SELECT id, ambassador_name, church
  FROM ambassador_contacts
  ORDER BY ambassador_name;

-- Grant SELECT on the view to the anon role only
GRANT SELECT ON ambassador_names TO anon;
