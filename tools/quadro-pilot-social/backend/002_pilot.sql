-- Local QUADRO social module. Authentication data is never part of a public graph.
CREATE TABLE social.pilot_accounts (
  id uuid PRIMARY KEY,
  email text UNIQUE NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 5 AND 254),
  password_record text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE social.pilot_sessions (
  token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  pilot_id uuid NOT NULL REFERENCES social.pilot_accounts(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX pilot_sessions_by_owner ON social.pilot_sessions(pilot_id);
CREATE INDEX pilot_sessions_expire ON social.pilot_sessions(expires_at);

CREATE TABLE social.pilot_challenges (
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('register','recover')),
  tag bytea NOT NULL CHECK (octet_length(tag) = 32),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (email,purpose)
);

-- A single row serializes graph writes on the local server. Polling reads only
-- revision and session identity, without fetching the potentially large body.
CREATE TABLE social.pilot_graph (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  body jsonb NOT NULL CHECK (jsonb_typeof(body)='object')
);
INSERT INTO social.pilot_graph (body) VALUES (
  '{"users":{},"teams":{},"projects":{},"events":{},"flights":{},"friends":{},"blocks":{},"chats":{},"news":{},"notices":{},"kits":{},"invites":{},"entries":{}}'
);

REVOKE ALL ON social.pilot_accounts, social.pilot_sessions,
  social.pilot_challenges, social.pilot_graph FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE (password_record) ON social.pilot_accounts TO quadro_app;
GRANT SELECT, INSERT, DELETE ON social.pilot_sessions TO quadro_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON social.pilot_challenges TO quadro_app;
GRANT SELECT, UPDATE (body, revision) ON social.pilot_graph TO quadro_app;
