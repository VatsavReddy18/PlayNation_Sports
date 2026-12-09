import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApplication } from '../server.mjs';

const hostInput = {
  organisationName: 'Northside Sports', organisationType: 'organisation', country: 'IN', state: 'KA', city: 'Bengaluru',
  sports: ['Pickleball'], phone: '+91 98765 43210', hostTermsAccepted: true
};

describe('versioned auth and host profile API', () => {
  let directory;
  let app;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-auth-phase08-'));
    app = createApplication({ dbPath: join(directory, 'test.sqlite') });
  });

  afterEach(async () => {
    app?.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('signup creates a player by default and rejects client supplied admin roles', async () => {
    const player = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Casey Player', email: 'casey@example.com', password: 'correct-horse-8', termsAccepted: true
    });
    expect(player.status).toBe(201);
    expect(player.body.user).toMatchObject({ fullName: 'Casey Player', role: 'player', hostProfile: null });
    expect(player.body.user.passwordHash).toBeUndefined();
    const tampered = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Admin Attempt', email: 'tamper@example.com', password: 'correct-horse-8', termsAccepted: true, role: 'admin'
    });
    expect(tampered.status).toBe(400);
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM users WHERE email = ?').get('tamper@example.com').count).toBe(0);
  });

  test('host signup saves the host profile and user in the same transaction', async () => {
    const response = await request.agent(app.server).post('/api/auth/signup').send({
      fullName: 'Morgan Host', email: 'morgan@example.com', password: 'correct-horse-8', role: 'host', ...hostInput
    });
    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ role: 'host', hostProfile: {
      organisationName: 'Northside Sports', organisationType: 'organisation', country: 'IN', state: 'KA', city: 'Bengaluru',
      sports: ['Pickleball'], kycStatus: 'not_started'
    } });
    expect(app.db.prepare('SELECT password_hash FROM users WHERE id = ?').get(response.body.user.id).password_hash).not.toBe('correct-horse-8');
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM host_profiles WHERE user_id = ?').get(response.body.user.id).count).toBe(1);
  });

  test('invalid host data and unsupported roles are rejected without partial users', async () => {
    const host = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Bad Host', email: 'badhost@example.com', password: 'correct-horse-8', role: 'host', termsAccepted: true
    });
    const role = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Bad Role', email: 'badrole@example.com', password: 'correct-horse-8', termsAccepted: true, role: 'superadmin'
    });
    expect(host.status).toBe(400);
    expect(role.status).toBe(400);
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM users').get().count).toBe(0);
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM host_profiles').get().count).toBe(0);
  });

  test('rejects duplicate emails and wrong passwords with clear responses', async () => {
    const input = { fullName: 'Casey Player', email: 'casey@example.com', password: 'correct-horse-8', termsAccepted: true };
    expect((await request(app.server).post('/api/auth/signup').send(input)).status).toBe(201);
    const duplicate = await request(app.server).post('/api/auth/signup').send(input);
    const wrongPassword = await request(app.server).post('/api/auth/login').send({ email: input.email, password: 'wrong-password' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.message).toMatch(/already exists/i);
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.message).toMatch(/incorrect/i);
  });

  test('a signed in player upgrades to host atomically and can read the host profile', async () => {
    const client = request.agent(app.server);
    const signup = await client.post('/api/auth/signup').send({
      fullName: 'Casey Player', email: 'casey@example.com', password: 'correct-horse-8', termsAccepted: true
    });
    const upgrade = await client.post('/api/v1/hosts/upgrade').send(hostInput);
    expect(upgrade.status).toBe(201);
    expect(upgrade.body.user.role).toBe('host');
    expect(upgrade.body.user.hostProfile.sports).toEqual(['Pickleball']);
    const profile = await client.get('/api/auth/profile');
    expect(profile.status).toBe(200);
    expect(profile.body.user).toMatchObject({ id: signup.body.user.id, role: 'host', hostProfile: { city: 'Bengaluru' } });
    expect(app.db.prepare('SELECT role FROM users WHERE id = ?').get(signup.body.user.id).role).toBe('host');
  });

  test('only a signed in player can upgrade to host', async () => {
    expect((await request(app.server).post('/api/v1/hosts/upgrade').send(hostInput)).status).toBe(401);
    const host = await request.agent(app.server).post('/api/auth/signup').send({
      fullName: 'Morgan Host', email: 'morgan@example.com', password: 'correct-horse-8', role: 'host', ...hostInput
    });
    const hostCookie = host.headers['set-cookie'][0].split(';')[0];
    const secondUpgrade = await request(app.server).post('/api/v1/hosts/upgrade').set('Cookie', hostCookie).send(hostInput);
    expect(secondUpgrade.status).toBe(403);
  });

  test('profile update edits only the authenticated user and supports host details', async () => {
    const hostClient = request.agent(app.server);
    const host = await hostClient.post('/api/auth/signup').send({
      fullName: 'Morgan Host', email: 'morgan@example.com', password: 'correct-horse-8', role: 'host', ...hostInput
    });
    const updated = await hostClient.patch('/api/auth/profile').send({
      fullName: 'Morgan Updated', city: 'Pune', state: 'MH', sports: ['Pickleball'], organisationName: 'Northside Pune'
    });
    expect(updated.status).toBe(200);
    expect(updated.body.user).toMatchObject({ fullName: 'Morgan Updated', hostProfile: { city: 'Pune', organisationName: 'Northside Pune', sports: ['Pickleball'] } });

    const playerClient = request.agent(app.server);
    const player = await playerClient.post('/api/auth/signup').send({
      fullName: 'Another Player', email: 'another@example.com', password: 'correct-horse-8', termsAccepted: true
    });
    const attemptedEdit = await playerClient.patch('/api/auth/profile').send({
      id: host.body.user.id, userId: host.body.user.id, fullName: 'Changed Someone Else', phone: '555-0101'
    });
    expect(attemptedEdit.status).toBe(200);
    expect(attemptedEdit.body.user.id).toBe(player.body.user.id);
    expect(app.db.prepare('SELECT full_name FROM users WHERE id = ?').get(host.body.user.id).full_name).toBe('Morgan Updated');
    const roleTamper = await playerClient.patch('/api/auth/profile').send({ fullName: 'Another Player', role: 'admin' });
    expect(roleTamper.status).toBe(400);
  });

  test('login attempts are rate limited', async () => {
    const responses = [];
    for (let index = 0; index < 6; index += 1) {
      responses.push(await request(app.server).post('/api/auth/login').send({ email: 'missing@example.com', password: 'correct-horse-8' }));
    }
    expect(responses.at(-1).status).toBe(429);
    expect(responses.at(-1).body.error.code).toBe('RATE_LIMITED');
  });

  test('applies pending migrations once and preserves existing users', async () => {
    app.close();
    const dbPath = join(directory, 'legacy.sqlite');
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      phone TEXT, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')));`);
    const hash = await bcrypt.hash('correct-horse-8', 4);
    legacy.prepare('INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)').run('existing-id', 'Existing Player', 'existing@example.com', hash);
    legacy.close();

    app = createApplication({ dbPath });
    expect(app.db.prepare('SELECT id, role FROM users WHERE id = ?').get('existing-id')).toEqual({ id: 'existing-id', role: 'player' });
    expect(app.db.prepare('SELECT version, filename, length(checksum) AS checksumLength FROM migration_history WHERE version = 1').get()).toMatchObject({ version: 1, filename: '001_host_profiles.sql', checksumLength: 64 });
    expect(app.db.prepare('SELECT version, filename, length(checksum) AS checksumLength FROM migration_history WHERE version = 2').get()).toMatchObject({ version: 2, filename: '002_country_regions.sql', checksumLength: 64 });
    expect(app.db.prepare('SELECT version, filename, length(checksum) AS checksumLength FROM migration_history WHERE version = 3').get()).toMatchObject({ version: 3, filename: '003_tournaments.sql', checksumLength: 64 });
    const newColumns = [
      ...app.db.prepare('PRAGMA table_info(users)').all().filter(item => ['country', 'city'].includes(item.name)),
      ...app.db.prepare('PRAGMA table_info(host_profiles)').all().filter(item => ['country', 'state'].includes(item.name))
    ];
    expect(newColumns).toHaveLength(4);
    for (const column of newColumns) expect(column.notnull).toBe(0);
    expect((await request(app.server).post('/api/auth/login').send({ email: 'existing@example.com', password: 'correct-horse-8' })).status).toBe(200);
    const legacyProfile = await request.agent(app.server).post('/api/auth/login').send({ email: 'existing@example.com', password: 'correct-horse-8' });
    const cookie = legacyProfile.headers['set-cookie'][0].split(';')[0];
    const loaded = await request(app.server).get('/api/auth/profile').set('Cookie', cookie);
    expect(loaded.status).toBe(200);
    expect(loaded.body.user).toMatchObject({ id: 'existing-id', fullName: 'Existing Player', country: null, city: null });
    const migrationsDirectory = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
    const migrationFiles = (await readdir(migrationsDirectory)).filter(filename => /^\d+_.+\.sql$/.test(filename));
    const firstStartupRows = app.db.prepare('SELECT version, filename, checksum FROM migration_history ORDER BY version').all();
    expect(firstStartupRows).toHaveLength(migrationFiles.length);
    app.close();
    app = createApplication({ dbPath });
    const restartRows = app.db.prepare('SELECT version, filename, checksum FROM migration_history ORDER BY version').all();
    expect(restartRows).toEqual(firstStartupRows);
    expect(app.db.prepare('SELECT full_name FROM users WHERE id = ?').get('existing-id').full_name).toBe('Existing Player');
  });
});
