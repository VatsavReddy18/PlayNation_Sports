import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApplication } from '../server.mjs';

describe('Phase 0 contact API', () => {
  let directory;
  let app;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-contact-'));
    const dbPath = join(directory, 'test.sqlite');
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`CREATE TABLE users (
      id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      phone TEXT, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
    ); CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`);
    const passwordHash = await bcrypt.hash('correct-horse-8', 4);
    legacyDb.prepare('INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)').run('existing-player', 'Existing Player', 'player@example.com', passwordHash);
    legacyDb.prepare('INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)').run('existing-admin', 'Existing Admin', 'admin@example.com', passwordHash);
    legacyDb.close();
    app = createApplication({ dbPath, adminEmails: ['ADMIN@example.com'] });
  });

  afterEach(async () => {
    app.db.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('stores a valid contact request and returns 201', async () => {
    const response = await request(app.server).post('/api/v1/contact').send({
      name: 'Alex Rivera', email: 'Alex@example.com', message: 'I would like to learn about pickleball events.'
    });
    expect(response.status).toBe(201);
    expect(response.body.message).toMatch(/Request received/);
    expect(response.body.contact).toMatchObject({ name: 'Alex Rivera', email: 'alex@example.com', status: 'new' });
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM contact_requests').get().count).toBe(1);
  });

  test('rejects an invalid email with a consistent validation error', async () => {
    const response = await request(app.server).post('/api/v1/contact').send({ name: 'Alex', email: 'wrong', message: 'Hello' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].field).toBe('email');
  });

  test('rejects missing fields', async () => {
    const response = await request(app.server).post('/api/v1/contact').send({});
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map(item => item.field)).toEqual(expect.arrayContaining(['name', 'email', 'message']));
  });

  test('rate limits repeated submissions', async () => {
    const input = { name: 'Alex Rivera', email: 'alex@example.com', message: 'Hello' };
    const responses = [];
    for (let index = 0; index < 7; index += 1) responses.push(await request(app.server).post('/api/v1/contact').send(input));
    expect(responses.at(-1).status).toBe(429);
    expect(responses.at(-1).body.error.code).toBe('RATE_LIMITED');
  });

  test('denies contact-list access to a signed-in player', async () => {
    const signup = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Alex Rivera', email: 'alex@example.com', password: 'correct-horse-8', confirmPassword: 'correct-horse-8', termsAccepted: true
    });
    expect(signup.status).toBe(201);
    expect(signup.body.user.role).toBe('player');
    const cookie = signup.headers['set-cookie'][0].split(';')[0];
    const response = await request(app.server).get('/api/v1/contact').set('Cookie', cookie);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  test('requires a session before listing contact requests', async () => {
    const response = await request(app.server).get('/api/v1/contact');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  test('safely migrates roles and promotes configured admins', async () => {
    const columns = app.db.prepare('PRAGMA table_info(users)').all().map(column => column.name);
    expect(columns).toContain('role');
    expect(app.db.prepare('SELECT role FROM users WHERE id = ?').get('existing-player').role).toBe('player');
    expect(app.db.prepare('SELECT role FROM users WHERE id = ?').get('existing-admin').role).toBe('admin');
    expect(app.db.prepare('SELECT id FROM users WHERE id = ?').get('existing-player').id).toBe('existing-player');
  });

  test('allows an ADMIN_EMAILS account to list requests after signing in', async () => {
    const login = await request(app.server).post('/api/auth/login').send({ email: 'admin@example.com', password: 'correct-horse-8' });
    expect(login.status).toBe(200);
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const response = await request(app.server).get('/api/v1/contact').set('Cookie', cookie);
    expect(response.status).toBe(200);
    expect(response.body.pagination).toMatchObject({ total: 0, page: 1, limit: 20 });
  });

  test('health and readiness endpoints respond', async () => {
    expect((await request(app.server).get('/api/v1/health')).body.status).toBe('ok');
    expect((await request(app.server).get('/api/v1/ready')).body).toMatchObject({ status: 'ready', database: 'sqlite' });
  });
});
