-- Preserve existing user IDs and dependent rows while allowing provider-only users.
CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT COLLATE NOCASE,
  phone TEXT,
  password_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'host', 'admin')),
  country TEXT CHECK (country IS NULL OR country IN ('IN', 'US')),
  city TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  phone_verified INTEGER NOT NULL DEFAULT 0 CHECK (phone_verified IN (0, 1)),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'locked', 'disabled')),
  profile_completed INTEGER NOT NULL DEFAULT 0 CHECK (profile_completed IN (0, 1)),
  terms_accepted_at TEXT,
  last_login_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO users_new (id, full_name, email, phone, password_hash, created_at, role, country, city,
  email_verified, account_status, profile_completed, updated_at)
SELECT id, full_name, email, phone, password_hash, created_at, role, country, city,
  CASE WHEN email IS NOT NULL THEN 1 ELSE 0 END, 'active', 1, datetime('now')
FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;
CREATE UNIQUE INDEX users_email_unique ON users(email COLLATE NOCASE) WHERE email IS NOT NULL;
CREATE INDEX users_phone ON users(phone) WHERE phone IS NOT NULL;

CREATE TABLE auth_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('email', 'google', 'apple', 'phone')),
  provider_user_id TEXT NOT NULL,
  provider_email TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (provider, provider_user_id)
);
CREATE INDEX auth_accounts_user_id ON auth_accounts(user_id);

INSERT INTO auth_accounts (id, user_id, provider, provider_user_id, provider_email, email_verified)
SELECT lower(hex(randomblob(16))), id, 'email', lower(email), email, 1
FROM users WHERE email IS NOT NULL;

CREATE TABLE password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX password_reset_user ON password_reset_tokens(user_id, expires_at);

CREATE TABLE email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX email_verification_user ON email_verification_tokens(user_id, expires_at);

CREATE TABLE phone_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  phone_number TEXT NOT NULL,
  country TEXT NOT NULL CHECK (country IN ('IN', 'US')),
  pending_full_name TEXT,
  requested_role TEXT NOT NULL DEFAULT 'player' CHECK (requested_role IN ('player', 'host')),
  provider_reference TEXT,
  purpose TEXT NOT NULL CHECK (purpose IN ('login', 'signup', 'link')),
  expires_at INTEGER NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  verified_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX phone_verification_lookup ON phone_verifications(phone_number, purpose, created_at);

CREATE TABLE oauth_transactions (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  state_hash TEXT NOT NULL UNIQUE,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  redirect_to TEXT NOT NULL,
  link_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX oauth_transaction_expiry ON oauth_transactions(expires_at);

CREATE TABLE auth_audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  provider TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failure')),
  created_at INTEGER NOT NULL
);
CREATE INDEX auth_audit_user ON auth_audit_logs(user_id, created_at);
