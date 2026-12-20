-- Only infrastructure metadata. The login role cannot change it.
CREATE SCHEMA social AUTHORIZATION quadro_admin;
REVOKE ALL ON SCHEMA social FROM PUBLIC;
CREATE TABLE social.installation (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT current_timestamp
);
INSERT INTO social.installation DEFAULT VALUES;
GRANT USAGE ON SCHEMA social TO quadro_app;
GRANT SELECT ON social.installation TO quadro_app;
