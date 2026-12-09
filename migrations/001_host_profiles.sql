CREATE TABLE host_profiles (
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  organisation_name TEXT NOT NULL,
  organisation_type TEXT NOT NULL CHECK (organisation_type IN ('individual', 'organisation')),
  city TEXT NOT NULL,
  sports TEXT NOT NULL CHECK (json_valid(sports)),
  phone TEXT NOT NULL,
  terms_accepted_at TEXT NOT NULL,
  kyc_status TEXT NOT NULL DEFAULT 'not_started' CHECK (kyc_status IN ('not_started', 'pending', 'verified', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
