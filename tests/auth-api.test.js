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
    expect(app.db.prepare("SELECT provider, provider_user_id FROM auth_accounts WHERE user_id = ?").get(player.body.user.id)).toEqual({ provider: 'email', provider_user_id: 'casey@example.com' });
    expect(app.db.prepare('SELECT terms_accepted_at, profile_completed FROM users WHERE id = ?').get(player.body.user.id)).toMatchObject({ profile_completed: 1 });
  });

  test('migration 004 preserves legacy relationships and permits provider-only accounts', async () => {
    const columns = app.db.prepare('PRAGMA table_info(users)').all();
    expect(columns.find(column => column.name === 'email').notnull).toBe(0);
    expect(columns.find(column => column.name === 'password_hash').notnull).toBe(0);
    expect(app.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    const identity = app.db.prepare("INSERT INTO users (id, full_name, role) VALUES ('google-only', 'Google User', 'player')");
    identity.run();
    app.db.prepare("INSERT INTO auth_accounts (id, user_id, provider, provider_user_id, provider_email, email_verified) VALUES ('google-account', 'google-only', 'google', 'google-subject-1', NULL, 0)").run();
    expect(app.db.prepare('SELECT email, password_hash FROM users WHERE id = ?').get('google-only')).toEqual({ email: null, password_hash: null });
    expect(app.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  test('disabled accounts cannot use an existing session', async () => {
    const client = request.agent(app.server);
    const signup = await client.post('/api/auth/signup').send({
      fullName: 'Disabled Player', email: 'disabled@example.com', password: 'correct-horse-8', termsAccepted: true
    });
    app.db.prepare("UPDATE users SET account_status = 'disabled' WHERE id = ?").run(signup.body.user.id);
    const response = await client.get('/api/auth/profile');
    expect(response.status).toBe(403);
    expect(response.body.error.message).toMatch(/account is not currently available/i);
  });

  test('changing password keeps the current session, revokes others, and logout-all revokes every session', async () => {
    const current = request.agent(app.server);
    const signup = await current.post('/api/auth/signup').send({
      fullName: 'Session User', email: 'sessions@example.com', password: 'original-pass-8', termsAccepted: true
    });
    const otherDevice = request.agent(app.server);
    expect((await otherDevice.post('/api/auth/login').send({ email: 'sessions@example.com', password: 'original-pass-8' })).status).toBe(200);

    const changed = await current.post('/api/auth/change-password').send({
      currentPassword: 'original-pass-8', newPassword: 'updated-password-9', confirmPassword: 'updated-password-9'
    });
    expect(changed.status).toBe(200);
    expect((await current.get('/api/auth/me')).status).toBe(200);
    expect((await otherDevice.get('/api/auth/me')).status).toBe(401);
    expect((await request(app.server).post('/api/auth/login').send({ email: 'sessions@example.com', password: 'original-pass-8' })).status).toBe(401);

    const anotherDevice = request.agent(app.server);
    expect((await anotherDevice.post('/api/auth/login').send({ email: 'sessions@example.com', password: 'updated-password-9' })).status).toBe(200);
    const allRevoked = await current.post('/api/auth/logout-all');
    expect(allRevoked.status).toBe(200);
    expect((await current.get('/api/auth/me')).status).toBe(401);
    expect((await anotherDevice.get('/api/auth/me')).status).toBe(401);
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?').get(signup.body.user.id).count).toBe(0);
  });

  test('ADMIN_EMAILS promotion waits for a verified email address', async () => {
    const dbPath = join(directory, 'admin-promotion.sqlite');
    app.close();
    app = createApplication({ dbPath, adminEmails: ['trusted@example.com'] });
    const signup = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Trusted User', email: 'trusted@example.com', password: 'correct-horse-8', termsAccepted: true
    });
    expect(signup.body.user.role).toBe('player');
    app.db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(signup.body.user.id);
    app.close();
    app = createApplication({ dbPath, adminEmails: ['trusted@example.com'] });
    expect(app.db.prepare('SELECT role FROM users WHERE id = ?').get(signup.body.user.id).role).toBe('admin');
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

  test('email verification and password recovery use single-use tokens and revoke sessions', async () => {
    const dbPath = join(directory, 'email-auth.sqlite');
    app.close();
    const messages = [];
    app = createApplication({ dbPath, authMailer: async message => { messages.push(message); } });
    const client = request.agent(app.server);
    const signup = await client.post('/api/auth/signup').send({
      fullName: 'Verified Player', email: 'verified@example.com', password: 'original-pass-8', termsAccepted: true
    });
    expect(signup.status).toBe(201);
    expect(signup.body.emailVerification).toBe('sent');
    expect(app.db.prepare('SELECT email_verified FROM users WHERE id = ?').get(signup.body.user.id).email_verified).toBe(0);

    const verifyToken = new URL(messages[0].url).searchParams.get('token');
    const verified = await request(app.server).post('/api/auth/email/verify').send({ token: verifyToken });
    expect(verified.status).toBe(200);
    expect(app.db.prepare('SELECT email_verified FROM users WHERE id = ?').get(signup.body.user.id).email_verified).toBe(1);
    expect((await request(app.server).post('/api/auth/email/verify').send({ token: verifyToken })).status).toBe(400);

    const forgot = await request(app.server).post('/api/auth/forgot-password').send({ email: 'verified@example.com' });
    expect(forgot.status).toBe(202);
    const resetToken = new URL(messages[1].url).searchParams.get('token');
    const reset = await request(app.server).post('/api/auth/reset-password').send({ token: resetToken, newPassword: 'replacement-pass-9', confirmPassword: 'replacement-pass-9' });
    expect(reset.status).toBe(200);
    expect((await client.get('/api/auth/profile')).status).toBe(401);
    expect((await request(app.server).post('/api/auth/reset-password').send({ token: resetToken, newPassword: 'another-pass-10' })).status).toBe(400);
    expect((await request(app.server).post('/api/auth/login').send({ email: 'verified@example.com', password: 'original-pass-8' })).status).toBe(401);
    expect((await request(app.server).post('/api/auth/login').send({ email: 'verified@example.com', password: 'replacement-pass-9' })).status).toBe(200);
  });

  test('password recovery response does not reveal an email transport failure or account existence', async () => {
    app.close();
    app = createApplication({ dbPath: join(directory, 'email-delivery-failure.sqlite'), authMailer: async () => { throw new Error('mail provider secret detail'); } });
    const signup = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Recovery User', email: 'recovery@example.com', password: 'correct-horse-8', termsAccepted: true
    });
    app.db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(signup.body.user.id);
    const existing = await request(app.server).post('/api/auth/forgot-password').send({ email: 'recovery@example.com' });
    const missing = await request(app.server).post('/api/auth/forgot-password').send({ email: 'missing@example.com' });
    expect(existing.status).toBe(202);
    expect(existing.body).toEqual(missing.body);
    expect(JSON.stringify(existing.body)).not.toContain('mail provider secret detail');
  });

  test('phone OTP creates a provider identity only after verification and rejects replay', async () => {
    const dbPath = join(directory, 'phone-auth.sqlite');
    app.close();
    const sentNumbers = [];
    app = createApplication({
      dbPath,
      phoneVerificationProvider: {
        configured: true,
        async send({ to }) { sentNumbers.push(to); return { reference: `verification-${sentNumbers.length}` }; },
        async check({ code }) { return { approved: code === '123456' }; }
      }
    });
    const existing = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Existing Email User', email: 'phone-owner@example.com', password: 'correct-horse-8',
      termsAccepted: true, country: 'IN', phone: '9876543210'
    });
    const pending = await request(app.server).post('/api/auth/phone/send-otp').send({
      phone: '9876543210', country: 'IN', purpose: 'signup', fullName: 'Phone Player', role: 'player', termsAccepted: true
    });
    expect(pending.status).toBe(202);
    expect(sentNumbers[0]).toBe('+919876543210');
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM auth_accounts WHERE provider = ?').get('phone').count).toBe(0);
    const verified = await request.agent(app.server).post('/api/auth/phone/verify-otp').send({ challengeId: pending.body.challengeId, code: '123456' });
    expect(verified.status).toBe(201);
    expect(verified.body.user.id).not.toBe(existing.body.user.id);
    expect(verified.body.user.phoneVerified).toBe(1);
    expect(verified.body.redirectTo).toContain('/complete-profile');
    expect(app.db.prepare("SELECT provider_user_id FROM auth_accounts WHERE user_id = ? AND provider = 'phone'").get(verified.body.user.id).provider_user_id).toBe('+919876543210');
    expect((await request(app.server).post('/api/auth/phone/verify-otp').send({ challengeId: pending.body.challengeId, code: '123456' })).status).toBe(400);

    const loginChallenge = await request(app.server).post('/api/auth/phone/send-otp').send({ phone: '+91 98765 43210', country: 'IN', purpose: 'login' });
    const login = await request.agent(app.server).post('/api/auth/phone/verify-otp').send({ challengeId: loginChallenge.body.challengeId, code: '123456' });
    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe(verified.body.user.id);
  });

  test('phone verification enforces attempt limit and resend cooldown without storing an OTP', async () => {
    app.close();
    let checks = 0;
    app = createApplication({
      dbPath: join(directory, 'phone-limits.sqlite'),
      phoneVerificationProvider: {
        configured: true,
        async send() { return { reference: 'verification-limited' }; },
        async check() { checks += 1; return { approved: false }; }
      }
    });
    const input = { phone: '2125550100', country: 'US', purpose: 'signup', fullName: 'Limited User', termsAccepted: true };
    const sent = await request(app.server).post('/api/auth/phone/send-otp').send(input);
    expect(sent.status).toBe(202);
    expect((await request(app.server).post('/api/auth/phone/send-otp').send(input)).status).toBe(429);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await request(app.server).post('/api/auth/phone/verify-otp').send({ challengeId: sent.body.challengeId, code: '000000' })).status).toBe(401);
    }
    expect((await request(app.server).post('/api/auth/phone/verify-otp').send({ challengeId: sent.body.challengeId, code: '000000' })).status).toBe(400);
    expect(checks).toBe(5);
    expect(app.db.prepare('PRAGMA table_info(phone_verifications)').all().some(column => /otp|code/i.test(column.name))).toBe(false);
  });

  test('phone linking requires a recent session and unlinking keeps one sign-in method', async () => {
    app.close();
    app = createApplication({
      dbPath: join(directory, 'phone-link.sqlite'),
      phoneVerificationProvider: {
        configured: true,
        async send() { return { reference: 'link-verification' }; },
        async check({ code }) { return { approved: code === '123456' }; }
      }
    });
    const client = request.agent(app.server);
    const signup = await client.post('/api/auth/signup').send({
      fullName: 'Linking User', email: 'linking@example.com', password: 'correct-horse-8', termsAccepted: true
    });
    const challenge = await client.post('/api/auth/accounts/link/start').send({ phone: '9876543210', country: 'IN' });
    expect(challenge.status).toBe(202);
    expect((await client.post('/api/auth/phone/verify-otp').send({ challengeId: challenge.body.challengeId, code: '123456' })).status).toBe(200);
    expect((await client.get('/api/auth/accounts')).body.accounts.map(item => item.provider).sort()).toEqual(['email', 'phone']);
    const unlinked = await client.post('/api/auth/accounts/unlink').send({ provider: 'phone' });
    expect(unlinked.status).toBe(200);
    expect(unlinked.body.accounts.map(item => item.provider)).toEqual(['email']);
    expect((await client.post('/api/auth/accounts/unlink').send({ provider: 'email', currentPassword: 'correct-horse-8' })).status).toBe(400);
    expect(app.db.prepare('SELECT phone_verified FROM users WHERE id = ?').get(signup.body.user.id).phone_verified).toBe(0);
  });

  test('phone auth is explicitly unavailable when Twilio Verify is not configured', async () => {
    const response = await request(app.server).post('/api/auth/phone/send-otp').send({ phone: '9876543210', country: 'IN', purpose: 'login' });
    expect(response.status).toBe(503);
    expect(response.body.error.message).toMatch(/SMS verification is not configured/i);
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
