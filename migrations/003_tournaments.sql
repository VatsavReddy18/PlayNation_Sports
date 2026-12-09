CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  organizer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 3 AND 120),
  description TEXT NOT NULL DEFAULT '',
  sport TEXT NOT NULL DEFAULT 'pickleball' CHECK (sport = 'pickleball'),
  event_type TEXT NOT NULL DEFAULT 'tournament' CHECK (event_type IN ('tournament', 'league', 'meetup')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled', 'completed')),
  country TEXT NOT NULL CHECK (country IN ('IN', 'US')),
  state TEXT NOT NULL,
  city TEXT NOT NULL,
  currency TEXT NOT NULL CHECK ((country = 'IN' AND currency = 'INR') OR (country = 'US' AND currency = 'USD')),
  timezone TEXT NOT NULL,
  venue_name TEXT NOT NULL DEFAULT '',
  venue_address TEXT NOT NULL DEFAULT '',
  venue_postal_code TEXT,
  venue_lat REAL,
  venue_lng REAL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  registration_opens_at TEXT,
  registration_closes_at TEXT,
  custom_rules TEXT NOT NULL DEFAULT '',
  cancelled_reason TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (end_at > start_at),
  CHECK (registration_opens_at IS NULL OR registration_closes_at IS NULL OR registration_opens_at < registration_closes_at),
  CHECK ((venue_lat IS NULL AND venue_lng IS NULL) OR (venue_lat BETWEEN -90 AND 90 AND venue_lng BETWEEN -180 AND 180))
);

CREATE INDEX tournaments_status_start ON tournaments(status, start_at);
CREATE INDEX tournaments_organizer ON tournaments(organizer_id);
CREATE INDEX tournaments_country_city ON tournaments(country, city);
CREATE INDEX tournaments_venue_geo ON tournaments(venue_lat, venue_lng);

CREATE TABLE tournament_staff (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('cohost', 'scorekeeper')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tournament_id, user_id)
);
CREATE INDEX tournament_staff_user ON tournament_staff(user_id, tournament_id);

CREATE TABLE divisions (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 100),
  format TEXT NOT NULL CHECK (format IN ('singles', 'doubles', 'mixed_doubles')),
  skill_level TEXT NOT NULL DEFAULT 'open' CHECK (skill_level IN ('beginner', 'intermediate', 'advanced', 'open')),
  min_age INTEGER CHECK (min_age IS NULL OR min_age BETWEEN 0 AND 120),
  fee_minor INTEGER NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
  max_teams INTEGER NOT NULL CHECK (max_teams BETWEEN 2 AND 4096),
  registered_count INTEGER NOT NULL DEFAULT 0 CHECK (registered_count >= 0 AND registered_count <= max_teams),
  scoring_rules TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(scoring_rules)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tournament_id, name)
);
CREATE INDEX divisions_tournament ON divisions(tournament_id, created_at, id);
