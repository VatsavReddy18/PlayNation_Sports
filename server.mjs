import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import helmet from 'helmet';
import { initializeContactModel } from './src/models/contactModel.js';
import { initializeTournamentSearch } from './src/models/tournamentModel.js';
import { handleContactRoute } from './src/routes/contactRoutes.js';
import { handleTournamentRoute } from './src/routes/tournamentRoutes.js';
import { handleLiveMatchRoute } from './src/routes/liveMatchRoutes.js';
import { createContactRateLimiter } from './src/middlewares/rateLimit.js';
import { sendApiError } from './src/middlewares/errorHandler.js';
import { createTwilioVerifyAdapter } from './src/services/phoneVerification.js';
import { cityFor, countryFor, formatPhoneNumber, publicRegionConfig, regionConfig, stateFor, validatePhone } from './playnation_all_in_one_app/components/region-config.js';

const root = dirname(fileURLToPath(import.meta.url));
const defaults = {
  siteRoot: resolve(root, process.env.PLAYNATION_SITE_ROOT || '.'),
  dbPath: resolve(root, process.env.PLAYNATION_DB_FILE || 'storage/playnation.sqlite'),
  apiBaseUrl: process.env.API_BASE_URL || '/api/v1',
  adminEmails: (process.env.ADMIN_EMAILS || '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean),
  port: Number(process.env.PORT || 3000)
};

export function createApplication(options = {}) {
  const settings = { ...defaults, ...options };
  settings.adminEmails = (settings.adminEmails || []).map(email => email.trim().toLowerCase()).filter(Boolean);
  mkdirSync(dirname(settings.dbPath), { recursive: true });
  const db = new DatabaseSync(settings.dbPath);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      phone TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS sessions_user_id ON sessions(user_id);
  `);
  const userColumns = db.prepare('PRAGMA table_info(users)').all().map(column => column.name);
  if (!userColumns.includes('role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player', 'host', 'admin'))");
  db.exec(`CREATE TABLE IF NOT EXISTS migration_history (
    version INTEGER PRIMARY KEY,
    filename TEXT NOT NULL UNIQUE,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  for (const migration of [
    { version: 1, filename: '001_host_profiles.sql' },
    { version: 2, filename: '002_country_regions.sql' },
    { version: 3, filename: '003_tournaments.sql' },
    { version: 4, filename: '004_auth_accounts.sql', rebuildsUsers: true },
    { version: 5, filename: '005_live_matches.sql' }
  ]) {
    const migrationSql = readFileSync(join(root, 'migrations', migration.filename), 'utf8');
    const migrationChecksum = createHash('sha256').update(migrationSql).digest('hex');
    const appliedMigration = db.prepare('SELECT filename, checksum FROM migration_history WHERE version = ?').get(migration.version);
    if (appliedMigration) {
      if (appliedMigration.filename !== migration.filename || appliedMigration.checksum !== migrationChecksum) {
        throw new Error(`Migration ${String(migration.version).padStart(3, '0')} checksum mismatch for ${migration.filename}.`);
      }
      continue;
    }
    if (migration.rebuildsUsers) db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(migrationSql);
      if (migration.rebuildsUsers) {
        const violations = db.prepare('PRAGMA foreign_key_check').all();
        if (violations.length) throw new Error(`Migration ${migration.filename} would break existing foreign keys.`);
      }
      db.prepare('INSERT INTO migration_history (version, filename, checksum) VALUES (?, ?, ?)').run(migration.version, migration.filename, migrationChecksum);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      if (migration.rebuildsUsers) db.exec('PRAGMA foreign_keys = ON');
    }
  }
  if (settings.adminEmails.length) {
    const marks = settings.adminEmails.map(() => '?').join(',');
    db.prepare(`UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE lower(email) IN (${marks}) AND email_verified = 1`).run(...settings.adminEmails);
  }
  initializeContactModel(db);
  initializeTournamentSearch(db);

  const statements = {
    userByEmail: db.prepare('SELECT id, full_name AS fullName, email, phone, role, country, city, email_verified AS emailVerified, phone_verified AS phoneVerified, profile_completed AS profileCompleted, account_status AS accountStatus FROM users WHERE email = ?'),
    userById: db.prepare('SELECT id, full_name AS fullName, email, phone, role, country, city, email_verified AS emailVerified, phone_verified AS phoneVerified, profile_completed AS profileCompleted, account_status AS accountStatus FROM users WHERE id = ?'),
    createUser: db.prepare("INSERT INTO users (id, full_name, email, phone, password_hash, role, country, city, terms_accepted_at, profile_completed, phone_verified, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))"),
    createAuthAccount: db.prepare('INSERT INTO auth_accounts (id, user_id, provider, provider_user_id, provider_email, email_verified) VALUES (?, ?, ?, ?, ?, ?)'),
    passwordByEmail: db.prepare('SELECT id, password_hash, account_status FROM users WHERE email = ?'),
    passwordById: db.prepare('SELECT password_hash FROM users WHERE id = ?'),
    authAccountsByUser: db.prepare('SELECT provider, provider_email AS email, email_verified AS emailVerified, created_at AS linkedAt FROM auth_accounts WHERE user_id = ? ORDER BY created_at'),
    countAuthAccounts: db.prepare('SELECT COUNT(*) AS count FROM auth_accounts WHERE user_id = ?'),
    deleteAuthAccount: db.prepare('DELETE FROM auth_accounts WHERE user_id = ? AND provider = ?'),
    sessionAgeByHash: db.prepare("SELECT (unixepoch('now') - unixepoch(created_at)) * 1000 AS ageMs FROM sessions WHERE user_id = ? AND token_hash = ?"),
    clearEmailPassword: db.prepare("UPDATE users SET email = NULL, password_hash = NULL, email_verified = 0, updated_at = datetime('now') WHERE id = ?"),
    clearVerifiedPhone: db.prepare("UPDATE users SET phone = NULL, phone_verified = 0, updated_at = datetime('now') WHERE id = ?"),
    demoteAdmin: db.prepare("UPDATE users SET role = 'player', updated_at = datetime('now') WHERE id = ? AND role = 'admin'"),
    demoteAdmin: db.prepare("UPDATE users SET role = 'player', updated_at = datetime('now') WHERE id = ? AND role = 'admin'"),
    updateLastLogin: db.prepare("UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"),
    updatePassword: db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?"),
    resetTokenByHash: db.prepare('SELECT id, user_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?'),
    createResetToken: db.prepare('INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'),
    consumeResetToken: db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL'),
    deleteResetTokens: db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL'),
    deleteUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    deleteOtherSessions: db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?'),
    verificationTokenByHash: db.prepare('SELECT id, user_id FROM email_verification_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?'),
    createVerificationToken: db.prepare('INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'),
    consumeVerificationToken: db.prepare('UPDATE email_verification_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL'),
    deleteVerificationTokens: db.prepare('DELETE FROM email_verification_tokens WHERE user_id = ? AND used_at IS NULL'),
    verifyUserEmail: db.prepare("UPDATE users SET email_verified = 1, updated_at = datetime('now') WHERE id = ?"),
    verifyEmailAccount: db.prepare("UPDATE auth_accounts SET email_verified = 1, updated_at = datetime('now') WHERE user_id = ? AND provider = 'email'"),
    authAccountByIdentity: db.prepare('SELECT user_id FROM auth_accounts WHERE provider = ? AND provider_user_id = ?'),
    createPhoneVerification: db.prepare('INSERT INTO phone_verifications (id, user_id, phone_number, country, pending_full_name, requested_role, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    phoneVerificationById: db.prepare('SELECT * FROM phone_verifications WHERE id = ?'),
    updatePhoneProviderReference: db.prepare('UPDATE phone_verifications SET provider_reference = ? WHERE id = ?'),
    deletePhoneVerification: db.prepare('DELETE FROM phone_verifications WHERE id = ?'),
    recentPhoneVerification: db.prepare('SELECT id FROM phone_verifications WHERE phone_number = ? AND created_at > ? AND verified_at IS NULL ORDER BY created_at DESC LIMIT 1'),
    incrementPhoneAttempts: db.prepare('UPDATE phone_verifications SET attempt_count = attempt_count + 1 WHERE id = ? AND verified_at IS NULL AND expires_at > ? AND attempt_count < 5'),
    consumePhoneVerification: db.prepare('UPDATE phone_verifications SET verified_at = ? WHERE id = ? AND verified_at IS NULL AND expires_at > ? AND attempt_count <= 5'),
    updateVerifiedPhone: db.prepare("UPDATE users SET phone = ?, phone_verified = 1, updated_at = datetime('now') WHERE id = ?"),
    auditAuth: db.prepare('INSERT INTO auth_audit_logs (id, user_id, event_type, provider, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    createSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    sessionUser: db.prepare(`SELECT u.id, u.full_name AS fullName, u.email, u.phone, u.role, u.country, u.city, u.account_status AS accountStatus, s.expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    updateProfile: db.prepare("UPDATE users SET full_name = ?, phone = ?, country = ?, city = ?, profile_completed = 1, updated_at = datetime('now') WHERE id = ?"),
    hostProfileByUser: db.prepare(`SELECT organisation_name AS organisationName, organisation_type AS organisationType,
      city, country, state, sports, phone, terms_accepted_at AS termsAcceptedAt, kyc_status AS kycStatus, created_at AS createdAt
      FROM host_profiles WHERE user_id = ?`),
    createHostProfile: db.prepare(`INSERT INTO host_profiles
      (user_id, organisation_name, organisation_type, city, country, state, sports, phone, terms_accepted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    updateHostProfile: db.prepare(`UPDATE host_profiles SET organisation_name = ?, organisation_type = ?, city = ?, country = ?, state = ?, sports = ?, phone = ? WHERE user_id = ?`),
    promoteToHost: db.prepare("UPDATE users SET role = 'host', country = ?, city = ? WHERE id = ? AND role = 'player'")
  };
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('DELETE FROM password_reset_tokens WHERE expires_at <= ? OR used_at IS NOT NULL').run(Date.now());
  db.prepare('DELETE FROM email_verification_tokens WHERE expires_at <= ? OR used_at IS NOT NULL').run(Date.now());
  db.prepare('DELETE FROM oauth_transactions WHERE expires_at <= ? OR consumed_at IS NOT NULL').run(Date.now());
  db.prepare('DELETE FROM phone_verifications WHERE expires_at < ?').run(Date.now() - 24 * 60 * 60 * 1000);
  const cookieName = 'playnation_session';
  const digest = value => createHash('sha256').update(value).digest('hex');
  const authMailer = settings.authMailer || null;
  const phoneVerificationProvider = settings.phoneVerificationProvider || createTwilioVerifyAdapter();
  const appBaseUrl = (process.env.APP_BASE_URL || `http://localhost:${settings.port}`).replace(/\/$/, '');
  async function sendAuthMail(message) {
    if (!authMailer) return false;
    await authMailer(message);
    return true;
  }
  async function issueEmailToken({ userId, email, kind }) {
    if (!authMailer) throw Object.assign(new Error('Email delivery is not configured.'), { status: 503, code: 'EMAIL_DELIVERY_UNAVAILABLE' });
    const token = randomBytes(32).toString('base64url');
    const tokenHash = digest(token);
    const now = Date.now();
    const isReset = kind === 'password-reset';
    const url = new URL(isReset ? '/reset-password' : '/verify-email', appBaseUrl);
    url.searchParams.set('token', token);
    withTransaction(() => {
      if (isReset) {
        statements.deleteResetTokens.run(userId);
        statements.createResetToken.run(randomBytes(16).toString('hex'), userId, tokenHash, now + 20 * 60 * 1000, now);
      } else {
        statements.deleteVerificationTokens.run(userId);
        statements.createVerificationToken.run(randomBytes(16).toString('hex'), userId, tokenHash, now + 24 * 60 * 60 * 1000, now);
      }
    });
    try {
      await sendAuthMail({
        to: email,
        subject: isReset ? 'Reset your PlayNation password' : 'Verify your PlayNation email',
        text: `${isReset ? 'Reset your password' : 'Verify your email'} using this single-use link: ${url.href}`,
        url: url.href
      });
    } catch (error) {
      withTransaction(() => isReset ? statements.deleteResetTokens.run(userId) : statements.deleteVerificationTokens.run(userId));
      throw Object.assign(new Error('Email delivery is currently unavailable.'), { status: 503, code: 'EMAIL_DELIVERY_UNAVAILABLE', cause: error });
    }
    return true;
  }
  const json = (res, status, data, headers = {}) => {
    const payload = data?.error && typeof data.error === 'string'
      ? { ...data, error: { code: status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'NOT_FOUND' : status === 429 ? 'RATE_LIMITED' : 'REQUEST_ERROR', message: data.error } }
      : data;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(payload));
  };
  function cookies(req) {
    return Object.fromEntries((req.headers.cookie || '').split(';').map(part => {
      const index = part.indexOf('=');
      return index < 0 ? ['', ''] : [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
    }).filter(([key]) => key));
  }
  function sessionCookie(token, maxAge) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
  }
  function rotatePresentedSession(req) {
    const existing = cookies(req)[cookieName];
    if (existing) statements.deleteSession.run(digest(existing));
  }
  function localHost(hostname) {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
  }
  function cors(req, res) {
    const origin = req.headers.origin;
    if (!origin) return true;
    let parsed;
    try { parsed = new URL(origin); } catch { return false; }
    let requestHost;
    try { requestHost = new URL(`http://${req.headers.host}`).hostname; } catch { return false; }
    const sameOrigin = origin === `http://${req.headers.host}` || origin === `https://${req.headers.host}`;
    const sameLocalHost = localHost(parsed.hostname) && parsed.hostname === requestHost;
    const configuredOrigins = (process.env.CORS_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
    if (!sameOrigin && !sameLocalHost && !configuredOrigins.includes(origin)) return false;
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    return true;
  }
  function validMutationOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return true;
    const configuredOrigins = (process.env.CORS_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
    try {
      const parsed = new URL(origin);
      const requestHost = new URL(`http://${req.headers.host}`).hostname;
      return origin === `http://${req.headers.host}` || origin === `https://${req.headers.host}` ||
        (localHost(parsed.hostname) && parsed.hostname === requestHost) || configuredOrigins.includes(origin);
    } catch { return false; }
  }
  async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16_384) throw Object.assign(new Error('Request body is too large.'), { status: 413, code: 'BODY_TOO_LARGE' });
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    if (!(req.headers['content-type'] || '').toLowerCase().includes('application/json')) throw Object.assign(new Error('Send request data as JSON.'), { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw Object.assign(new Error('Request body contains invalid JSON.'), { status: 400, code: 'INVALID_JSON' }); }
  }
  async function requireUser(req, res) {
    const token = cookies(req)[cookieName];
    if (!token) { json(res, 401, { error: 'Please sign in to continue.' }); return null; }
    const session = statements.sessionUser.get(digest(token));
    if (!session || session.expires_at <= Date.now()) {
      statements.deleteSession.run(digest(token));
      res.setHeader('Set-Cookie', sessionCookie('', 0));
      json(res, 401, { error: 'Your session has expired. Please sign in again.' });
      return null;
    }
    if (session.accountStatus !== 'active') {
      statements.deleteSession.run(digest(token));
      res.setHeader('Set-Cookie', sessionCookie('', 0));
      json(res, 403, { error: 'This account is not currently available. Contact support for help.' });
      return null;
    }
    req.user = { id: session.id, role: session.role };
    return { id: session.id, role: session.role, fullName: session.fullName, email: session.email, phone: session.phone, country: session.country, city: session.city };
  }
  async function getOptionalUser(req) {
    const token = cookies(req)[cookieName];
    if (!token) return null;
    const session = statements.sessionUser.get(digest(token));
    if (!session || session.expires_at <= Date.now()) {
      statements.deleteSession.run(digest(token));
      return null;
    }
    if (session.accountStatus !== 'active') {
      statements.deleteSession.run(digest(token));
      return null;
    }
    req.user = { id: session.id, role: session.role };
    return { id: session.id, role: session.role, fullName: session.fullName, email: session.email, phone: session.phone, country: session.country, city: session.city };
  }
  function createSession(userId, remember) {
    const token = randomBytes(32).toString('base64url');
    const maxAge = remember ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
    statements.createSession.run(digest(token), userId, Date.now() + maxAge * 1000);
    return { token, maxAge };
  }
  function withTransaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function publicUser(userId) {
    const user = statements.userById.get(userId);
    if (!user) return null;
    const row = statements.hostProfileByUser.get(userId);
    let hostProfile = null;
    if (row) {
      try { hostProfile = { ...row, sports: JSON.parse(row.sports) }; }
      catch { hostProfile = { ...row, sports: [] }; }
    }
    const city = cityFor(user.country, user.city);
    return { ...user, state: hostProfile?.state || city?.state || null, hostProfile };
  }
  function validEmail(email) {
    return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
  const supportedHostSports = new Set(regionConfig.sports.filter(sport => sport.enabled).map(sport => sport.name));
  function validateRegion(body, { required = false, fallback = {} } = {}) {
    const country = body.country === undefined ? (fallback.country || null) : body.country;
    const city = body.city === undefined ? (fallback.city || null) : body.city;
    const state = body.state === undefined ? (fallback.state || null) : body.state;
    if (country === null && !required && !city && !state) return { value: { country: null, state: null, city: null } };
    if (!countryFor(country)) return { error: 'Choose India or United States.' };
    if (state && !stateFor(country, state)) return { error: `Choose a valid state or union territory for ${countryFor(country).name}.` };
    const cityRecord = city ? cityFor(country, city) : null;
    if (city && !cityRecord) return { error: `Choose a city listed for ${countryFor(country).name}.` };
    if (cityRecord && state && cityRecord.state !== state) return { error: `${cityRecord.name} does not belong to the selected state.` };
    if (required && (!cityRecord || !cityRecord.state)) return { error: 'Choose a country, state, and city.' };
    return { value: { country, state: cityRecord?.state || state || null, city: cityRecord?.name || null } };
  }
  function validateHostProfile(body, { requireRegion = true } = {}) {
    const organisationType = body.organisationType === 'individual' ? 'individual' : body.organisationType === 'organisation' ? 'organisation' : '';
    const organisationName = typeof body.organisationName === 'string' ? body.organisationName.trim() : '';
    const region = body.country || body.state || requireRegion
      ? validateRegion(body, { required: requireRegion })
      : { value: { country: null, state: null, city: typeof body.city === 'string' ? body.city.trim() : null } };
    if (region.error) return region;
    const city = region.value.city;
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const sports = Array.isArray(body.sports) ? [...new Set(body.sports)] : [];
    if (!organisationType) return { error: 'Choose an organizer type.' };
    if (organisationType === 'organisation' && (organisationName.length < 2 || organisationName.length > 120)) return { error: 'Enter your organisation name.' };
    if (!city || city.length < 2 || city.length > 100) return { error: 'Choose your city.' };
    if (sports.length !== 1 || sports.some(sport => !supportedHostSports.has(sport))) return { error: 'Pickleball is the only available sport right now.' };
    if (phone.length > 40 || (region.value.country ? !validatePhone(phone, region.value.country) : phone.replace(/\D/g, '').length < 7)) {
      return { error: region.value.country ? `Enter a valid ${countryFor(region.value.country).name} phone number.` : 'Enter a valid phone number.' };
    }
    if (!(body.hostTermsAccepted === true || body.termsAccepted === true)) return { error: 'Accept the host terms to continue.' };
    return { value: { ...region.value, organisationName: organisationName || 'Individual organizer', organisationType, sports, phone: region.value.country ? formatPhoneNumber(phone, region.value.country) : phone } };
  }
  const authRateLimits = settings.authRateLimits || {
    signup: createContactRateLimiter({ limit: 5 }),
    login: createContactRateLimiter({ limit: 5 }),
    passwordReset: createContactRateLimiter({ limit: 5 }),
    emailVerification: createContactRateLimiter({ limit: 5 }),
    phoneSend: createContactRateLimiter({ limit: 5 }),
    phoneVerify: createContactRateLimiter({ limit: 10 })
  };
  const phoneNumberRateLimit = createContactRateLimiter({ limit: 3, windowMs: 60 * 60 * 1000 });
  function rateLimitAuth(req, kind) {
    const address = req.socket.remoteAddress || 'unknown';
    const limiter = authRateLimits[kind];
    if (!limiter) throw Object.assign(new Error('Authentication rate limit is not configured.'), { status: 500, code: 'RATE_LIMIT_NOT_CONFIGURED' });
    limiter(`${address}:${kind}`);
  }
  function phoneE164(phone, country) {
    if (!validatePhone(phone, country)) return null;
    const digits = String(phone).replace(/\D/g, '');
    return `${countryFor(country).phoneCode}${digits.slice(-10)}`;
  }
  function createHostProfile(userId, profile) {
    statements.createHostProfile.run(userId, profile.organisationName, profile.organisationType, profile.city,
      profile.country, profile.state, JSON.stringify(profile.sports), profile.phone, new Date().toISOString());
  }
  async function hostRoute(req, res, pathname) {
    if (req.method !== 'POST' || pathname !== '/api/v1/hosts/upgrade') return false;
    const user = await requireUser(req, res);
    if (!user) return true;
    if (user.role !== 'player') return json(res, 403, { error: 'Only player accounts can register as a host.' }), true;
    const body = await readBody(req);
    const parsed = validateHostProfile(body);
    if (parsed.error) return json(res, 400, { error: parsed.error }), true;
    try {
      withTransaction(() => {
        createHostProfile(user.id, parsed.value);
        statements.updateProfile.run(user.fullName, parsed.value.phone, parsed.value.country, parsed.value.city, user.id);
        const result = statements.promoteToHost.run(parsed.value.country, parsed.value.city, user.id);
        if (result.changes !== 1) throw Object.assign(new Error('Only player accounts can register as a host.'), { status: 403 });
      });
    } catch (error) {
      if (error.status) return json(res, error.status, { error: error.message }), true;
      if (String(error.message).includes('UNIQUE')) return json(res, 409, { error: 'A host profile already exists for this account.' }), true;
      throw error;
    }
    return json(res, 201, { message: 'Host profile created.', user: publicUser(user.id) }), true;
  }
  async function authRoute(req, res, pathname) {
    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const user = await requireUser(req, res);
      if (user) json(res, 200, { user });
      return true;
    }
    if (req.method === 'GET' && pathname === '/api/v1/regions') {
      json(res, 200, publicRegionConfig());
      return true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/signup') {
      rateLimitAuth(req, 'signup');
      const body = await readBody(req);
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : password;
      const role = body.role === undefined ? 'player' : body.role;
      if (!['player', 'host'].includes(role)) return json(res, 400, { error: 'Choose Player or Host to create an account.' }), true;
      if (fullName.length < 2 || fullName.length > 100) return json(res, 400, { error: 'Enter your name (2 to 100 characters).' }), true;
      if (!validEmail(email)) return json(res, 400, { error: 'Enter a valid email address.' }), true;
      if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return json(res, 400, { error: 'Password must be at least 8 characters and no more than 72 bytes.' }), true;
      if (confirmPassword !== password) return json(res, 400, { error: 'Passwords do not match.' }), true;
      const termsAccepted = body.termsAccepted === true || body.acceptedTerms === true;
      const region = validateRegion(body, { required: role === 'host' });
      if (region.error) return json(res, 400, { error: region.error }), true;
      let hostProfile = null;
      if (role === 'host') {
        const parsed = validateHostProfile({ ...body, ...region.value });
        if (parsed.error) return json(res, 400, { error: parsed.error }), true;
        hostProfile = parsed.value;
      } else if (!termsAccepted) return json(res, 400, { error: 'Accept the terms to create an account.' }), true;
      const phone = hostProfile?.phone || (typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) || null : null);
      if (phone && region.value.country && !validatePhone(phone, region.value.country)) return json(res, 400, { error: `Enter a valid ${countryFor(region.value.country).name} phone number.` }), true;
      if (statements.userByEmail.get(email)) return json(res, 409, { error: 'An account with this email already exists.' }), true;
      const userId = randomBytes(16).toString('hex');
      const passwordHash = await bcrypt.hash(password, 12);
      try {
        withTransaction(() => {
          const acceptedAt = termsAccepted || hostProfile ? new Date().toISOString() : null;
          statements.createUser.run(userId, fullName, email, phone ? formatPhoneNumber(phone, region.value.country) : null, passwordHash, role, region.value.country, region.value.city, acceptedAt, 1, 0);
          statements.createAuthAccount.run(randomBytes(16).toString('hex'), userId, 'email', email, email, 0);
          if (hostProfile) createHostProfile(userId, hostProfile);
        });
      }
      catch (error) {
        if (String(error.message).includes('UNIQUE')) return json(res, 409, { error: 'An account with this email already exists.' }), true;
        throw error;
      }
      let verificationDelivery = 'unavailable';
      if (authMailer) {
        try {
          await issueEmailToken({ userId, email, kind: 'email-verification' });
          verificationDelivery = 'sent';
        } catch (error) {
          if (error.status !== 503) throw error;
        }
      }
      rotatePresentedSession(req);
      statements.updateLastLogin.run(userId);
      const session = createSession(userId, body.remember === true || body.rememberMe === true);
      return json(res, 201, { message: 'Account created successfully.', emailVerification: verificationDelivery, user: publicUser(userId) }, { 'Set-Cookie': sessionCookie(session.token, session.maxAge) }), true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      rateLimitAuth(req, 'login');
      const body = await readBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!validEmail(email) || !password) return json(res, 400, { error: 'Enter a valid email address and password.' }), true;
      const row = statements.passwordByEmail.get(email);
      if (!row || !(await bcrypt.compare(password, row.password_hash))) return json(res, 401, { error: 'Email or password is incorrect.' }), true;
      if (row.account_status !== 'active') return json(res, 403, { error: 'This account is not currently available. Contact support for help.' }), true;
      rotatePresentedSession(req);
      statements.updateLastLogin.run(row.id);
      const session = createSession(row.id, body.remember === true || body.rememberMe === true);
      return json(res, 200, { message: 'Signed in successfully.', user: publicUser(row.id) }, { 'Set-Cookie': sessionCookie(session.token, session.maxAge) }), true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      const token = cookies(req)[cookieName];
      if (token) statements.deleteSession.run(digest(token));
      return json(res, 200, { message: 'Signed out successfully.' }, { 'Set-Cookie': sessionCookie('', 0) }), true;
    }
    if (req.method === 'POST' && ['/api/auth/forgot-password', '/api/auth/password-reset/request'].includes(pathname)) {
      rateLimitAuth(req, 'passwordReset');
      const body = await readBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!validEmail(email)) return json(res, 400, { error: 'Enter a valid email address.' }), true;
      if (!authMailer) return json(res, 503, { error: 'Password recovery is temporarily unavailable because email delivery is not configured.' }), true;
      const account = db.prepare("SELECT id, email FROM users WHERE email = ? AND email_verified = 1 AND password_hash IS NOT NULL AND account_status = 'active'").get(email);
      if (account) {
        try {
          await issueEmailToken({ userId: account.id, email: account.email, kind: 'password-reset' });
          statements.auditAuth.run(randomBytes(16).toString('hex'), account.id, 'password_reset_requested', 'email', 'success', Date.now());
        } catch {
          statements.auditAuth.run(randomBytes(16).toString('hex'), account.id, 'password_reset_requested', 'email', 'failure', Date.now());
        }
      }
      return json(res, 202, { message: 'If an eligible account matches that address, a password reset link has been sent.' }), true;
    }
    if (req.method === 'POST' && ['/api/auth/reset-password', '/api/auth/password-reset/confirm'].includes(pathname)) {
      rateLimitAuth(req, 'passwordReset');
      const body = await readBody(req);
      const token = typeof body.token === 'string' ? body.token : '';
      const password = typeof body.newPassword === 'string' ? body.newPassword : typeof body.password === 'string' ? body.password : '';
      if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return json(res, 400, { error: 'Password must be at least 8 characters and no more than 72 bytes.' }), true;
      if (body.confirmPassword !== undefined && body.confirmPassword !== password) return json(res, 400, { error: 'Passwords do not match.' }), true;
      const found = statements.resetTokenByHash.get(digest(token), Date.now());
      if (!found) return json(res, 400, { error: 'This password reset link is invalid or expired. Request a new one.' }), true;
      const passwordHash = await bcrypt.hash(password, 12);
      let userId = null;
      withTransaction(() => {
        const current = statements.resetTokenByHash.get(digest(token), Date.now());
        if (!current) return;
        userId = current.user_id;
        statements.updatePassword.run(passwordHash, userId);
        statements.consumeResetToken.run(Date.now(), current.id);
        statements.deleteUserSessions.run(userId);
        statements.auditAuth.run(randomBytes(16).toString('hex'), userId, 'password_reset_completed', 'email', 'success', Date.now());
      });
      if (!userId) return json(res, 400, { error: 'This password reset link is invalid or expired. Request a new one.' }), true;
      const email = db.prepare('SELECT email FROM users WHERE id = ?').get(userId)?.email;
      if (email && authMailer) sendAuthMail({ to: email, subject: 'Your PlayNation password was changed', text: 'Your PlayNation password was changed. If you did not make this change, contact PlayNation support.' }).catch(() => {});
      return json(res, 200, { message: 'Password updated. Sign in with your new password.' }, { 'Set-Cookie': sessionCookie('', 0) }), true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/email/send-verification') {
      rateLimitAuth(req, 'emailVerification');
      const user = await requireUser(req, res);
      if (!user) return true;
      if (!user.email) return json(res, 400, { error: 'Add an email address before requesting verification.' }), true;
      const row = statements.userById.get(user.id);
      if (row.emailVerified) return json(res, 200, { message: 'Your email is already verified.' }), true;
      try {
        await issueEmailToken({ userId: user.id, email: user.email, kind: 'email-verification' });
      } catch (error) {
        return json(res, error.status || 503, { error: error.status ? error.message : 'Email verification is temporarily unavailable.' }), true;
      }
      return json(res, 202, { message: 'A verification link has been sent to your email address.' }), true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/email/verify') {
      rateLimitAuth(req, 'emailVerification');
      const body = await readBody(req);
      const token = typeof body.token === 'string' ? body.token : '';
      let userId = null;
      withTransaction(() => {
        const row = statements.verificationTokenByHash.get(digest(token), Date.now());
        if (!row) return;
        userId = row.user_id;
        statements.consumeVerificationToken.run(Date.now(), row.id);
        statements.verifyUserEmail.run(userId);
        statements.verifyEmailAccount.run(userId);
        if (settings.adminEmails.length) {
          const marks = settings.adminEmails.map(() => '?').join(',');
          db.prepare(`UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE id = ? AND lower(email) IN (${marks})`).run(userId, ...settings.adminEmails);
        }
        statements.auditAuth.run(randomBytes(16).toString('hex'), userId, 'email_verified', 'email', 'success', Date.now());
      });
      if (!userId) return json(res, 400, { error: 'This verification link is invalid or expired. Request a new one.' }), true;
      return json(res, 200, { message: 'Email verified successfully.' }), true;
    }
    if (req.method === 'POST' && ['/api/auth/phone/send-otp', '/api/auth/accounts/link/start'].includes(pathname)) {
      rateLimitAuth(req, 'phoneSend');
      const body = await readBody(req);
      const country = body.country;
      const phone = phoneE164(body.phone, country);
      const purpose = pathname === '/api/auth/accounts/link/start' ? 'link' : body.purpose || 'login';
      const requestedRole = body.role === undefined ? 'player' : body.role;
      if (!phone || !countryFor(country)) return json(res, 400, { error: 'Enter a valid India or US phone number.' }), true;
      if (!['login', 'signup', 'link'].includes(purpose)) return json(res, 400, { error: 'Choose a valid phone verification purpose.' }), true;
      if (!['player', 'host'].includes(requestedRole)) return json(res, 400, { error: 'Choose Player or Host to create an account.' }), true;
      const name = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      if (purpose === 'signup' && (name.length < 2 || name.length > 100 || body.termsAccepted !== true)) {
        return json(res, 400, { error: 'Enter your name and accept the terms before creating an account.' }), true;
      }
      let linkUserId = null;
      if (purpose === 'link') {
        const user = await requireUser(req, res);
        if (!user) return true;
        linkUserId = user.id;
        const currentToken = cookies(req)[cookieName];
        const authAge = currentToken ? statements.sessionAgeByHash.get(user.id, digest(currentToken))?.ageMs : null;
        if (!Number.isFinite(authAge) || authAge < 0 || authAge > 10 * 60 * 1000) return json(res, 401, { error: 'Sign in again before linking a sign-in method.' }), true;
        const linked = statements.authAccountByIdentity.get('phone', phone);
        if (linked && linked.user_id !== user.id) return json(res, 409, { error: 'That phone number cannot be linked to this account.' }), true;
      }
      const address = req.socket.remoteAddress || 'unknown';
      phoneNumberRateLimit(`${address}:${phone}`);
      if (!phoneVerificationProvider.configured) return json(res, 503, { error: 'Phone sign-in is unavailable because SMS verification is not configured.' }), true;
      if (statements.recentPhoneVerification.get(phone, Date.now() - 60_000)) {
        return json(res, 429, { error: 'Please wait 60 seconds before requesting another code.' }), true;
      }
      const challengeId = randomBytes(16).toString('hex');
      const now = Date.now();
      statements.createPhoneVerification.run(challengeId, linkUserId, phone, country, purpose === 'signup' ? name : null, requestedRole, purpose, now + 10 * 60 * 1000, now);
      try {
        const sent = await phoneVerificationProvider.send({ to: phone });
        statements.updatePhoneProviderReference.run(sent.reference, challengeId);
      } catch (error) {
        statements.deletePhoneVerification.run(challengeId);
        return json(res, error.status || 503, { error: error.status ? error.message : 'Phone verification is temporarily unavailable.' }), true;
      }
      return json(res, 202, { challengeId, expiresIn: 600, resendAfter: 60, message: 'If this number can use PlayNation phone sign-in, a verification code has been sent.' });
    }
    if (req.method === 'POST' && pathname === '/api/auth/phone/verify-otp') {
      rateLimitAuth(req, 'phoneVerify');
      const body = await readBody(req);
      const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      if (!challengeId || !/^\d{4,10}$/.test(code)) return json(res, 400, { error: 'Enter the verification code that was sent.' }), true;
      const challenge = statements.phoneVerificationById.get(challengeId);
      if (!challenge || challenge.expires_at <= Date.now() || challenge.verified_at || challenge.attempt_count >= 5 || !challenge.provider_reference) {
        return json(res, 400, { error: 'This phone verification request is invalid or expired. Request a new code.' }), true;
      }
      statements.incrementPhoneAttempts.run(challengeId, Date.now());
      let checked;
      try { checked = await phoneVerificationProvider.check({ to: challenge.phone_number, code }); }
      catch { return json(res, 503, { error: 'Phone verification is temporarily unavailable.' }), true; }
      if (!checked.approved) {
        statements.auditAuth.run(randomBytes(16).toString('hex'), challenge.user_id, 'phone_verification_failed', 'phone', 'failure', Date.now());
        return json(res, 401, { error: 'The verification code is incorrect or expired.' }), true;
      }
      let consumed = false;
      withTransaction(() => { consumed = statements.consumePhoneVerification.run(Date.now(), challengeId, Date.now()).changes === 1; });
      if (!consumed) return json(res, 400, { error: 'This phone verification request is invalid or expired. Request a new code.' }), true;

      const identity = statements.authAccountByIdentity.get('phone', challenge.phone_number);
      if (challenge.purpose === 'link') {
        if (!challenge.user_id) return json(res, 401, { error: 'Sign in again before linking a phone number.' }), true;
        if (identity && identity.user_id !== challenge.user_id) return json(res, 409, { error: 'That phone number is linked to another account.' }), true;
        if (!identity) {
          withTransaction(() => {
            statements.createAuthAccount.run(randomBytes(16).toString('hex'), challenge.user_id, 'phone', challenge.phone_number, null, 0);
            statements.updateVerifiedPhone.run(formatPhoneNumber(challenge.phone_number, challenge.country), challenge.user_id);
            statements.auditAuth.run(randomBytes(16).toString('hex'), challenge.user_id, 'phone_linked', 'phone', 'success', Date.now());
          });
        }
        return json(res, 200, { message: 'Phone number verified and linked.' });
      }

      let userId = identity?.user_id || null;
      let created = false;
      if (!userId && challenge.purpose === 'signup') {
        userId = randomBytes(16).toString('hex');
        try {
          withTransaction(() => {
            statements.createUser.run(userId, challenge.pending_full_name, null, formatPhoneNumber(challenge.phone_number, challenge.country), null,
              'player', challenge.country, null, new Date().toISOString(), 0, 1);
            statements.createAuthAccount.run(randomBytes(16).toString('hex'), userId, 'phone', challenge.phone_number, null, 0);
            statements.updateLastLogin.run(userId);
            statements.auditAuth.run(randomBytes(16).toString('hex'), userId, 'phone_signup', 'phone', 'success', Date.now());
          });
          created = true;
        } catch (error) {
          if (!String(error.message).includes('UNIQUE')) throw error;
          userId = statements.authAccountByIdentity.get('phone', challenge.phone_number)?.user_id || null;
        }
      }
      if (!userId) return json(res, 401, { error: 'Phone number or verification code is incorrect.' }), true;
      const account = statements.userById.get(userId);
      if (!account || account.accountStatus !== 'active') return json(res, 403, { error: 'This account is not currently available. Contact support for help.' }), true;
      if (!created) statements.updateLastLogin.run(userId);
      rotatePresentedSession(req);
      const session = createSession(userId, body.remember === true);
      const redirectTo = created
        ? (challenge.requested_role === 'host' ? '/host/register' : '/complete-profile?next=%2Fdiscover')
        : !account.profileCompleted
          ? (account.role === 'host' ? '/host/register' : '/complete-profile?next=%2Fdiscover')
          : (account.role === 'admin' ? '/dashboard' : account.role === 'host' ? '/host' : '/discover');
      return json(res, created ? 201 : 200, { message: created ? 'Phone account created.' : 'Signed in successfully.', user: publicUser(userId), redirectTo }, { 'Set-Cookie': sessionCookie(session.token, session.maxAge) });
    }
    if (req.method === 'POST' && pathname === '/api/auth/change-password') {
      const user = await requireUser(req, res);
      if (!user) return true;
      const body = await readBody(req);
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const password = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return json(res, 400, { error: 'Password must be at least 8 characters and no more than 72 bytes.' }), true;
      if (body.confirmPassword !== undefined && body.confirmPassword !== password) return json(res, 400, { error: 'Passwords do not match.' }), true;
      const credentials = statements.passwordById.get(user.id);
      if (!credentials?.password_hash || !(await bcrypt.compare(currentPassword, credentials.password_hash))) return json(res, 401, { error: 'Current password is incorrect.' }), true;
      const passwordHash = await bcrypt.hash(password, 12);
      const currentToken = cookies(req)[cookieName];
      withTransaction(() => {
        statements.updatePassword.run(passwordHash, user.id);
        statements.deleteOtherSessions.run(user.id, currentToken ? digest(currentToken) : '');
        statements.auditAuth.run(randomBytes(16).toString('hex'), user.id, 'password_changed', 'email', 'success', Date.now());
      });
      if (user.email && authMailer) sendAuthMail({ to: user.email, subject: 'Your PlayNation password was changed', text: 'Your PlayNation password was changed. If you did not make this change, contact PlayNation support.' }).catch(() => {});
      return json(res, 200, { message: 'Password changed successfully.' });
    }
    if (req.method === 'POST' && pathname === '/api/auth/logout-all') {
      const user = await requireUser(req, res);
      if (!user) return true;
      statements.deleteUserSessions.run(user.id);
      return json(res, 200, { message: 'Signed out from all devices.' }, { 'Set-Cookie': sessionCookie('', 0) }), true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/accounts/unlink') {
      const user = await requireUser(req, res);
      if (!user) return true;
      const body = await readBody(req);
      const provider = typeof body.provider === 'string' ? body.provider : '';
      if (!['email', 'google', 'apple', 'phone'].includes(provider)) return json(res, 400, { error: 'Choose a valid sign-in method.' }), true;
      const linked = statements.authAccountsByUser.all(user.id);
      if (!linked.some(account => account.provider === provider)) return json(res, 404, { error: 'That sign-in method is not linked.' }), true;
      if (linked.length <= 1) return json(res, 400, { error: 'Keep at least one sign-in method linked to your account.' }), true;
      const sessionToken = cookies(req)[cookieName];
      const sessionAge = sessionToken ? statements.sessionAgeByHash.get(user.id, digest(sessionToken))?.ageMs : null;
      if (!Number.isFinite(sessionAge) || sessionAge < 0 || sessionAge > 10 * 60 * 1000) return json(res, 401, { error: 'Sign in again before changing linked sign-in methods.' }), true;
      if (provider === 'email') {
        const password = typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const account = statements.passwordById.get(user.id);
        if (!account?.password_hash || !(await bcrypt.compare(password, account.password_hash))) return json(res, 401, { error: 'Current password is incorrect.' }), true;
      }
      withTransaction(() => {
        statements.deleteAuthAccount.run(user.id, provider);
        if (provider === 'email') statements.clearEmailPassword.run(user.id);
        if (provider === 'email') statements.demoteAdmin.run(user.id);
        if (provider === 'email') statements.demoteAdmin.run(user.id);
        if (provider === 'phone') statements.clearVerifiedPhone.run(user.id);
        statements.auditAuth.run(randomBytes(16).toString('hex'), user.id, 'authentication_method_unlinked', provider, 'success', Date.now());
      });
      return json(res, 200, { message: 'Sign-in method removed.', accounts: statements.authAccountsByUser.all(user.id) });
    }
    if (req.method === 'GET' && pathname === '/api/auth/accounts') {
      const user = await requireUser(req, res);
      if (user) json(res, 200, { accounts: statements.authAccountsByUser.all(user.id) });
      return true;
    }
    if (req.method === 'GET' && pathname === '/api/auth/profile') {
      const user = await requireUser(req, res);
      if (user) json(res, 200, { user: publicUser(user.id) });
      return true;
    }
    if (req.method === 'PATCH' && pathname === '/api/auth/profile') {
      const user = await requireUser(req, res);
      if (!user) return true;
      const body = await readBody(req);
      if (Object.hasOwn(body, 'role')) return json(res, 400, { error: 'Account role cannot be changed here.' }), true;
      const fullName = body.fullName === undefined ? user.fullName : typeof body.fullName === 'string' ? body.fullName.trim() : '';
      if (fullName.length < 2 || fullName.length > 100) return json(res, 400, { error: 'Enter your name (2 to 100 characters).' }), true;
      const phone = body.phone === undefined ? user.phone : typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) || null : null;
      const hasRegionInput = ['country', 'state', 'city'].some(field => Object.hasOwn(body, field));
      const hostProfileExisting = user.role === 'host' ? statements.hostProfileByUser.get(user.id) : null;
      const location = hasRegionInput
        ? validateRegion({
          country: body.country === undefined ? user.country : body.country,
          city: body.city === undefined ? user.city : body.city,
          state: body.state === undefined ? hostProfileExisting?.state : body.state
        })
        : { value: { country: user.country || null, city: user.city || null, state: hostProfileExisting?.state || cityFor(user.country, user.city)?.state || null } };
      if (location.error) return json(res, 400, { error: location.error }), true;
      if (Object.hasOwn(body, 'phone') && phone && location.value.country && !validatePhone(phone, location.value.country)) {
        return json(res, 400, { error: `Enter a valid ${countryFor(location.value.country).name} phone number.` }), true;
      }
      let profile = null;
      const hostDetailsChanged = ['organisationName', 'organisationType', 'sports'].some(field => Object.hasOwn(body, field));
      if (hostDetailsChanged || (hasRegionInput && user.role === 'host')) {
        if (user.role !== 'host') return json(res, 403, { error: 'Register as a host before editing host details.' }), true;
        const existing = hostProfileExisting;
        if (!existing) return json(res, 409, { error: 'Host profile is unavailable.' }), true;
        const parsed = validateHostProfile({
          organisationName: body.organisationName === undefined ? existing.organisationName : body.organisationName,
          organisationType: body.organisationType === undefined ? existing.organisationType : body.organisationType,
          city: location.value.city === null ? existing.city : location.value.city,
          country: location.value.country,
          state: location.value.state,
          sports: body.sports === undefined ? JSON.parse(existing.sports) : body.sports,
          phone: body.phone === undefined ? existing.phone : body.phone,
          hostTermsAccepted: true
        }, { requireRegion: Boolean(location.value.country) });
        if (parsed.error) return json(res, 400, { error: parsed.error }), true;
        profile = parsed.value;
      }
      withTransaction(() => {
        statements.updateProfile.run(fullName, phone ? (location.value.country ? formatPhoneNumber(phone, location.value.country) : phone) : null, location.value.country, location.value.city, user.id);
        if (profile) statements.updateHostProfile.run(profile.organisationName, profile.organisationType, profile.city, profile.country, profile.state, JSON.stringify(profile.sports), profile.phone, user.id);
      });
      return json(res, 200, { message: 'Profile updated.', user: publicUser(user.id) }), true;
    }
    return false;
  }

  const securityHeaders = helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, strictTransportSecurity: process.env.NODE_ENV === 'production' ? undefined : false });
  const rateLimit = settings.rateLimit || createContactRateLimiter();
  const tournamentRateLimit = settings.tournamentRateLimit || createContactRateLimiter({ limit: 60 });
  const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
  const pageSafetyScript = `<style>
    #pn-page-script-error[hidden]{display:none!important}#pn-page-script-error{position:fixed;z-index:2147483647;inset:0;display:grid;place-items:center;padding:1.25rem;background:rgba(8,25,54,.78);color:#0f2f63;font:16px/1.5 system-ui,sans-serif}#pn-page-script-error>div{width:min(100%,32rem);padding:2rem;border-radius:1.25rem;background:#fff;box-shadow:0 1rem 4rem rgba(0,0,0,.24)}#pn-page-script-error h1{margin:0 0 .75rem;font-size:1.5rem}#pn-page-script-error p{margin:0 0 1.25rem}#pn-page-script-error nav{display:flex;flex-wrap:wrap;gap:.75rem}#pn-page-script-error a,#pn-page-script-error button{display:inline-flex;align-items:center;justify-content:center;min-height:2.75rem;padding:.65rem 1rem;border:0;border-radius:999px;background:#c2e029;color:#0f2f63;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
    #pn-noscript-warning{position:fixed;z-index:2147483646;inset:1rem 1rem auto;padding:1rem;border:2px solid #0f2f63;border-radius:1rem;background:#fff;color:#0f2f63;font:600 1rem/1.5 system-ui,sans-serif}
  </style><script>
    (()=>{let failure='';const render=()=>{if(!failure||!document.body)return;let panel=document.getElementById('pn-page-script-error');if(!panel){panel=document.createElement('section');panel.id='pn-page-script-error';panel.hidden=true;panel.setAttribute('role','alert');panel.setAttribute('aria-live','assertive');panel.innerHTML='<div><h1>This page hit a problem</h1><p data-pn-error-copy></p><nav><button type="button" data-pn-reload>Reload page</button><a href="/">Go to PlayNation home</a></nav></div>';document.body.append(panel);panel.querySelector('[data-pn-reload]').addEventListener('click',()=>location.reload())}panel.querySelector('[data-pn-error-copy]').textContent=failure;panel.hidden=false};const show=message=>{failure=message;if(document.body)render()};window.addEventListener('error',event=>{if(event.target?.tagName==='SCRIPT')show('A page script could not load. Reload the page or return home.');else if(event instanceof ErrorEvent)show('A page script stopped unexpectedly. Reload the page or return home.')},true);window.addEventListener('unhandledrejection',()=>show('A page script stopped unexpectedly. Reload the page or return home.'));document.addEventListener('DOMContentLoaded',render,{once:true})})();
  </script>`;
  const pageRoutes = new Map([
    ['/','/playnation_all_in_one_app/code.html'], ['/login','/playnation_sign_in/code.html'], ['/signup','/playnation_create_account/code.html'],
    ['/app','/playnation_all_in_one_app/code.html'], ['/discover','/playnation_discover_tournaments/code.html'], ['/live','/playnation_live_match_centre/code.html'],
    ['/rankings','/playnation_player_rankings/code.html'], ['/dashboard','/playnation_dashboard_host/code.html'], ['/host','/playnation_host_management_console/code.html'],
    ['/courts','/playnation_courts/code.html'], ['/phone','/playnation_phone_auth/code.html'],
    ['/verify-phone','/playnation_phone_auth/code.html'], ['/complete-profile','/playnation_profile/code.html'],
    ['/profile','/playnation_profile/code.html'], ['/host/register','/playnation_host_registration/code.html'],
    ['/forgot-password','/playnation_forgot_password/code.html'], ['/reset-password','/playnation_reset_password/code.html'],
    ['/verify-email','/playnation_verify_email/code.html']
  ]);
  const legacyPageRoutes = new Map([
    ['/playnation_sign_in/code.html','/login'], ['/playnation_create_account/code.html','/signup'], ['/playnation_all_in_one_app/code.html','/app'],
    ['/playnation_profile/code.html','/profile'], ['/playnation_host_registration/code.html','/host/register'], ['/playnation_phone_auth/code.html','/phone'],
    ['/playnation_discover_tournaments/code.html','/discover'], ['/playnation_live_match_centre/code.html','/live'], ['/playnation_player_rankings/code.html','/rankings'],
    ['/playnation_dashboard_host/code.html','/dashboard'], ['/playnation_host_management_console/code.html','/host'],
    ['/playnation_tournament_detail/code.html','/tournaments'],
    ['/auth/login.html','/login'], ['/auth/signup.html','/signup'], ['/discover/discover.html','/discover'], ['/live-matches/livematches.html','/live'],
    ['/rankings/rankings.html','/rankings'], ['/dashboard/dashboard.html','/dashboard'], ['/host/hostconsole.html','/host'],
    ['/tournament-detail/tournamentdetail.html','/tournaments']
  ]);
  const server = createServer(async (req, res) => {
    try {
      await new Promise((resolveMiddleware, rejectMiddleware) => securityHeaders(req, res, error => error ? rejectMiddleware(error) : resolveMiddleware()));
      if (!cors(req, res)) return json(res, 403, { error: 'This site is not allowed to access the API.' });
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/')) {
        if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) && !validMutationOrigin(req)) return json(res, 403, { error: 'Request origin is not allowed.' });
        if (req.method === 'GET' && url.pathname === '/api/v1/config') return json(res, 200, { apiBaseUrl: settings.apiBaseUrl });
        if (req.method === 'GET' && url.pathname === '/api/v1/health') return json(res, 200, { status: 'ok' });
        if (req.method === 'GET' && url.pathname === '/api/v1/ready') {
          try { db.prepare('SELECT 1').get(); return json(res, 200, { status: 'ready', database: 'sqlite' }); }
          catch { throw Object.assign(new Error('Database is not ready.'), { status: 503, code: 'DATABASE_NOT_READY' }); }
        }
        const hostHandled = await hostRoute(req, res, url.pathname);
        if (hostHandled) return;
        const contactHandled = await handleContactRoute(req, res, { db, pathname: url.pathname, searchParams: url.searchParams, readBody, getUser: requireUser, rateLimit, json });
        if (contactHandled) return;
        const tournamentHandled = await handleTournamentRoute(req, res, { db, pathname: url.pathname, searchParams: url.searchParams, readBody, getUser: requireUser, getOptionalUser, rateLimit: tournamentRateLimit, json });
        if (tournamentHandled) return;
        const liveMatchHandled = await handleLiveMatchRoute(req, res, { db, pathname: url.pathname, searchParams: url.searchParams, readBody, getUser: requireUser, getOptionalUser, rateLimit: tournamentRateLimit, json });
        if (liveMatchHandled) return;
        const handled = await authRoute(req, res, url.pathname);
        if (!handled) return json(res, 404, { error: 'API route not found.' });
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
      const pathname = decodeURIComponent(url.pathname);
      let redirectTo = legacyPageRoutes.get(pathname.toLowerCase());
      if (redirectTo) {
        if (redirectTo === '/tournaments') redirectTo = `/tournaments/${encodeURIComponent(url.searchParams.get('id') || 'blr-pickleball-open')}`;
        else if (url.search) redirectTo += url.search;
        res.writeHead(301, { Location: redirectTo, 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (/^\/playnation_all_in_one_app\/components\/[a-z0-9._-]+\.(?:css|js|webp)$/i.test(pathname)) {
        const asset = resolve(settings.siteRoot, `.${normalize(pathname).replaceAll('/', sep)}`);
        if (asset === settings.siteRoot || !asset.startsWith(settings.siteRoot + sep)) return json(res, 403, { error: 'Forbidden.' });
        if (!existsSync(asset) || !statSync(asset).isFile()) return json(res, 404, { error: 'Asset not found.' });
        res.writeHead(200, { 'Content-Type': mime[extname(asset).toLowerCase()], 'Cache-Control': 'no-cache' });
        if (req.method === 'HEAD') return res.end();
        createReadStream(asset).pipe(res);
        return;
      }
      let pageFile = pageRoutes.get(pathname);
      let status = 200;
      if (/^\/tournaments\/[^/]+\/?$/.test(pathname)) pageFile = '/playnation_tournament_detail/code.html';
      if (!pageFile) { pageFile = '/playnation_404/code.html'; status = 404; }
      const staticPath = pageFile || pathname;
      const file = resolve(settings.siteRoot, `.${normalize(staticPath).replaceAll('/', sep)}`);
      if (file !== settings.siteRoot && !file.startsWith(settings.siteRoot + sep)) return json(res, 403, { error: 'Forbidden.' });
      if (!existsSync(file) || !statSync(file).isFile()) return json(res, 404, { error: 'Page not found.' });
      const contentType = mime[extname(file).toLowerCase()] || 'application/octet-stream';
      res.writeHead(status, { 'Content-Type': contentType });
      if (req.method === 'HEAD') return res.end();
      if (extname(file).toLowerCase() === '.html') {
        const pageHtml = readFileSync(file, 'utf8')
          .replace(/<head([^>]*)>/i, `<head$1>${pageSafetyScript}`)
          .replace(/<body([^>]*)>/i, `<body$1><noscript><aside id="pn-noscript-warning" role="alert">JavaScript is turned off. Enable JavaScript and reload PlayNation to use this page.</aside></noscript>`);
        res.end(pageHtml);
      } else createReadStream(file).pipe(res);
    } catch (error) {
      if (res.headersSent) { res.destroy(error); return; }
      if (req.url.startsWith('/api/')) return sendApiError(res, error);
      if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : 'The server could not complete this request.' });
      else res.destroy(error);
      if (!error.status) console.error(error);
    }
  });
  return { server, db, close: () => {
    if (server.listening) server.close(() => db.close());
    else db.close();
  } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const app = createApplication();
  app.server.listen(defaults.port, '0.0.0.0', () => console.log(`PLAYNATION listening at http://localhost:${defaults.port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.server.close(() => { app.db.close(); process.exit(0); }));
}
