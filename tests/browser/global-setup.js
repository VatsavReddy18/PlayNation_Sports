import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { createApplication } from '../../server.mjs';

export async function setupE2eDatabase(databasePath) {
  await mkdir(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    phone TEXT, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player','host','admin')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const passwordHash = await bcrypt.hash('phase08-admin-pass', 4);
  db.prepare('INSERT INTO users (id, full_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
    .run('pw-admin-user', 'Playwright Administrator', 'playwright-admin@example.com', passwordHash, 'admin');
  const hostHash = await bcrypt.hash('phase08-host-pass', 4);
  db.prepare('INSERT INTO users (id, full_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
    .run('pw-host-user', 'Playwright Host', 'playwright-host@example.com', hostHash, 'host');
  db.close();

  const app = createApplication({ dbPath: databasePath });
  try {
    const insertTournament = app.db.prepare(`INSERT INTO tournaments
      (id, organizer_id, name, description, sport, event_type, status, country, state, city, currency, timezone,
       venue_name, venue_address, start_at, end_at, registration_opens_at, registration_closes_at, published_at)
      VALUES (?, 'pw-host-user', ?, 'Browser test match.', 'pickleball', 'tournament', 'published', ?, ?, ?, ?, ?,
       'Playwright Courts', '1 Browser Lane', '2030-06-01T10:00:00Z', '2030-06-01T18:00:00Z', NULL, NULL, datetime('now'))`);
    const insertDivision = app.db.prepare("INSERT INTO divisions (id, tournament_id, name, format, max_teams) VALUES (?, ?, 'Open Doubles', 'doubles', 16)");
    const insertMatch = app.db.prepare(`INSERT INTO live_matches
      (id, tournament_id, division_id, court_label, team_a, team_b, score_a, score_b, sets_a, sets_b, game_label)
      VALUES (?, ?, ?, ?, ?, ?, 7, 4, 'Sets: 1', 'Sets: 0', 'GAME 2 · TO 11')`);
    for (const item of [
      { country: 'IN', id: 'pw-in-tournament', match: 'pw-in-match', city: 'Bengaluru', state: 'KA', currency: 'INR', timezone: 'Asia/Kolkata' },
      { country: 'US', id: 'pw-us-tournament', match: 'pw-us-match', city: 'New York', state: 'NY', currency: 'USD', timezone: 'America/New_York' }
    ]) {
      const division = `${item.id}-division`;
      insertTournament.run(item.id, `${item.city} Browser Open`, item.country, item.state, item.city, item.currency, item.timezone);
      insertDivision.run(division, item.id);
      insertMatch.run(item.match, item.id, division, `Court 1 · ${item.city}`, `${item.city} Team A`, `${item.city} Team B`);
    }
  } finally { app.close(); }
}
