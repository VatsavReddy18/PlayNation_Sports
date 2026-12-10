CREATE TABLE live_matches (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  division_id TEXT REFERENCES divisions(id) ON DELETE SET NULL,
  court_label TEXT NOT NULL CHECK (length(court_label) BETWEEN 1 AND 80),
  team_a TEXT NOT NULL CHECK (length(team_a) BETWEEN 1 AND 120),
  team_b TEXT NOT NULL CHECK (length(team_b) BETWEEN 1 AND 120),
  score_a INTEGER NOT NULL DEFAULT 0 CHECK (score_a >= 0),
  score_b INTEGER NOT NULL DEFAULT 0 CHECK (score_b >= 0),
  sets_a TEXT NOT NULL DEFAULT '',
  sets_b TEXT NOT NULL DEFAULT '',
  game_label TEXT NOT NULL DEFAULT 'GAME 1 · TO 11',
  status TEXT NOT NULL DEFAULT 'LIVE' CHECK (status IN ('LIVE', 'FINAL', 'PAUSED')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX live_matches_tournament_status ON live_matches(tournament_id, status);
