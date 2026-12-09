/*
# Enforce a single canonical form for ambassador email addresses

1. Changes
   - Existing ambassador email addresses are trimmed and lower-cased.
   - A trigger normalises every future insert and update the same way.
   - A unique index on the normalised address prevents two ambassador records
     that differ only by letter case or surrounding spaces.

2. Why this matters
   1. Report submissions and account matching are keyed on the email address.
      Two records differing only by case could cause a lookup to land on the
      wrong ambassador.
*/

UPDATE public.ambassador_contacts
SET email = lower(btrim(email))
WHERE email IS NOT NULL AND email <> lower(btrim(email));

CREATE OR REPLACE FUNCTION public.normalize_ambassador_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS NOT NULL THEN
    NEW.email := lower(btrim(NEW.email));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS normalize_ambassador_email_trg ON public.ambassador_contacts;

CREATE TRIGGER normalize_ambassador_email_trg
BEFORE INSERT OR UPDATE ON public.ambassador_contacts
FOR EACH ROW EXECUTE FUNCTION public.normalize_ambassador_email();

CREATE UNIQUE INDEX IF NOT EXISTS ambassador_contacts_email_unique_idx
ON public.ambassador_contacts (lower(btrim(email)))
WHERE email IS NOT NULL;
