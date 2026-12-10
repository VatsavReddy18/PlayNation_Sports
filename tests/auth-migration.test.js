import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApplication } from '../server.mjs';

describe('auth migration 004 preserves existing tournament data', () => {
  let directory;
  let app;

  afterEach(async () => {
    app?.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('keeps host profiles, sessions, tournaments, staff, divisions and login intact', async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-auth-migration-'));
    const dbPath = join(directory, 'legacy.sqlite');
    const db = new DatabaseSync(dbPath);
    db.exec(`PRAGMA foreign_keys = ON;
      CREATE TABLE users (
        id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        phone TEXT, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')),
        role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player','host','admin'))
      );
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX sessions_user_id ON sessions(user_id);
      CREATE TABLE migration_history (version INTEGER PRIMARY KEY, filename TEXT NOT NULL UNIQUE, checksum TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (datetime('now')));`);

    const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
    for (const [version, filename] of [[1, '001_host_profiles.sql'], [2, '002_country_regions.sql'], [3, '003_tournaments.sql']]) {
      const sql = await readFile(join(migrationsDir, filename), 'utf8');
      db.exec('BEGIN IMMEDIATE');
      db.exec(sql);
      db.prepare('INSERT INTO migration_history (version, filename, checksum) VALUES (?, ?, ?)')
        .run(version, filename, createHash('sha256').update(sql).digest('hex'));
      db.exec('COMMIT');
    }

    const passwordHash = await bcrypt.hash('legacy-host-password-8', 4);
    db.prepare(`INSERT INTO users (id, full_name, email, phone, password_hash, role, country, city)
      VALUES ('legacy-host', 'Legacy Host', 'legacy-host@example.test', '+91 98765 43210', ?, 'host', 'IN', 'Bengaluru')`).run(passwordHash);
    db.prepare(`INSERT INTO host_profiles (user_id, organisation_name, organisation_type, city, country, state, sports, phone, terms_accepted_at)
      VALUES ('legacy-host', 'Legacy Sports Club', 'organisation', 'Bengaluru', 'IN', 'KA', '["Pickleball"]', '+91 98765 43210', datetime('now'))`).run();
    db.prepare(`INSERT INTO tournaments (id, organizer_id, name, country, state, city, currency, timezone, start_at, end_at)
      VALUES ('legacy-event', 'legacy-host', 'Legacy Pickleball Open', 'IN', 'KA', 'Bengaluru', 'INR', 'Asia/Kolkata', '2030-01-01T10:00:00+05:30', '2030-01-01T17:00:00+05:30')`).run();
    db.prepare("INSERT INTO tournament_staff (tournament_id, user_id, role) VALUES ('legacy-event', 'legacy-host', 'cohost')").run();
    db.prepare("INSERT INTO divisions (id, tournament_id, name, format, max_teams) VALUES ('legacy-division', 'legacy-event', 'Open Doubles', 'doubles', 32)").run();
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('legacy-session-hash', 'legacy-host', ?)").run(Date.now() + 60_000);
    db.close();

    app = createApplication({ dbPath });
    expect(app.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(app.db.prepare('SELECT id, role, country, city FROM users WHERE id = ?').get('legacy-host')).toEqual({ id: 'legacy-host', role: 'host', country: 'IN', city: 'Bengaluru' });
    expect(app.db.prepare('SELECT organisation_name FROM host_profiles WHERE user_id = ?').get('legacy-host').organisation_name).toBe('Legacy Sports Club');
    expect(app.db.prepare('SELECT name FROM tournaments WHERE id = ?').get('legacy-event').name).toBe('Legacy Pickleball Open');
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM tournament_staff WHERE tournament_id = ?').get('legacy-event').count).toBe(1);
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM divisions WHERE tournament_id = ?').get('legacy-event').count).toBe(1);
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE token_hash = ?').get('legacy-session-hash').count).toBe(1);
    expect(app.db.prepare("SELECT provider_user_id FROM auth_accounts WHERE user_id = 'legacy-host' AND provider = 'email'").get().provider_user_id).toBe('legacy-host@example.test');
    const login = await request(app.server).post('/api/auth/login').send({ email: 'legacy-host@example.test', password: 'legacy-host-password-8' });
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ id: 'legacy-host', role: 'host', emailVerified: 1, hostProfile: { organisationName: 'Legacy Sports Club' } });
  });
});
