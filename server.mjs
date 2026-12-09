import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, extname, normalize, resolve, sep } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import helmet from 'helmet';
import { initializeContactModel } from './src/models/contactModel.js';
import { handleContactRoute } from './src/routes/contactRoutes.js';
import { createContactRateLimiter } from './src/middlewares/rateLimit.js';
import { sendApiError } from './src/middlewares/errorHandler.js';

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
  if (settings.adminEmails.length) {
    const marks = settings.adminEmails.map(() => '?').join(',');
    db.prepare(`UPDATE users SET role = 'admin' WHERE lower(email) IN (${marks})`).run(...settings.adminEmails);
  }
  initializeContactModel(db);

  const statements = {
    userByEmail: db.prepare('SELECT id, full_name AS fullName, email, phone, role FROM users WHERE email = ?'),
    userById: db.prepare('SELECT id, full_name AS fullName, email, phone, role FROM users WHERE id = ?'),
    createUser: db.prepare('INSERT INTO users (id, full_name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)'),
    passwordByEmail: db.prepare('SELECT id, password_hash FROM users WHERE email = ?'),
    createSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
    sessionUser: db.prepare(`SELECT u.id, u.full_name AS fullName, u.email, u.phone, u.role, s.expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    updateProfile: db.prepare('UPDATE users SET full_name = ?, phone = ? WHERE id = ?')
  };
  const cookieName = 'playnation_session';
  const digest = value => createHash('sha256').update(value).digest('hex');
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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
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
    req.user = { id: session.id, role: session.role };
    return { id: session.id, role: session.role, fullName: session.fullName, email: session.email, phone: session.phone };
  }
  function createSession(userId, remember) {
    const token = randomBytes(32).toString('base64url');
    const maxAge = remember ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
    statements.createSession.run(digest(token), userId, Date.now() + maxAge * 1000);
    return { token, maxAge };
  }
  function validEmail(email) {
    return typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
  async function authRoute(req, res, pathname) {
    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const user = await requireUser(req, res);
      if (user) json(res, 200, { user });
      return true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/signup') {
      const body = await readBody(req);
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : password;
      const termsAccepted = body.termsAccepted === true || body.acceptedTerms === true;
      if (fullName.length < 2 || fullName.length > 100) return json(res, 400, { error: 'Enter your name (2 to 100 characters).' }), true;
      if (!validEmail(email)) return json(res, 400, { error: 'Enter a valid email address.' }), true;
      if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return json(res, 400, { error: 'Password must be at least 8 characters and no more than 72 bytes.' }), true;
      if (confirmPassword !== password) return json(res, 400, { error: 'Passwords do not match.' }), true;
      if (!termsAccepted) return json(res, 400, { error: 'Accept the terms to create an account.' }), true;
      if (statements.userByEmail.get(email)) return json(res, 409, { error: 'An account with this email already exists.' }), true;
      const userId = randomBytes(16).toString('hex');
      const passwordHash = await bcrypt.hash(password, 12);
      try { statements.createUser.run(userId, fullName, email, typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) || null : null, passwordHash); }
      catch (error) {
        if (String(error.message).includes('UNIQUE')) return json(res, 409, { error: 'An account with this email already exists.' }), true;
        throw error;
      }
      const session = createSession(userId, body.remember === true || body.rememberMe === true);
      return json(res, 201, { message: 'Account created successfully.', user: statements.userById.get(userId) }, { 'Set-Cookie': sessionCookie(session.token, session.maxAge) }), true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!validEmail(email) || !password) return json(res, 400, { error: 'Enter a valid email address and password.' }), true;
      const row = statements.passwordByEmail.get(email);
      if (!row || !(await bcrypt.compare(password, row.password_hash))) return json(res, 401, { error: 'Email or password is incorrect.' }), true;
      const session = createSession(row.id, body.remember === true || body.rememberMe === true);
      return json(res, 200, { message: 'Signed in successfully.', user: statements.userById.get(row.id) }, { 'Set-Cookie': sessionCookie(session.token, session.maxAge) }), true;
    }
    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      const token = cookies(req)[cookieName];
      if (token) statements.deleteSession.run(digest(token));
      return json(res, 200, { message: 'Signed out successfully.' }, { 'Set-Cookie': sessionCookie('', 0) }), true;
    }
    if (req.method === 'GET' && pathname === '/api/auth/profile') {
      const user = await requireUser(req, res);
      if (user) json(res, 200, { user });
      return true;
    }
    if (req.method === 'PATCH' && pathname === '/api/auth/profile') {
      const user = await requireUser(req, res);
      if (!user) return true;
      const body = await readBody(req);
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      if (fullName.length < 2 || fullName.length > 100) return json(res, 400, { error: 'Enter your name (2 to 100 characters).' }), true;
      const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) || null : null;
      statements.updateProfile.run(fullName, phone, user.id);
      return json(res, 200, { message: 'Profile updated.', user: statements.userById.get(user.id) }), true;
    }
    return false;
  }

  const securityHeaders = helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, strictTransportSecurity: process.env.NODE_ENV === 'production' ? undefined : false });
  const rateLimit = settings.rateLimit || createContactRateLimiter();
  const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon' };
  const pageRoutes = new Map([
    ['/','/playnation_all_in_one_app/code.html'], ['/login','/playnation_sign_in/code.html'], ['/signup','/playnation_create_account/code.html'],
    ['/app','/playnation_all_in_one_app/code.html'], ['/discover','/playnation_discover_tournaments/code.html'], ['/live','/playnation_live_match_centre/code.html'],
    ['/rankings','/playnation_player_rankings/code.html'], ['/dashboard','/playnation_dashboard_host/code.html'], ['/host','/playnation_host_management_console/code.html']
  ]);
  const legacyPageRoutes = new Map([
    ['/playnation_sign_in/code.html','/login'], ['/playnation_create_account/code.html','/signup'], ['/playnation_all_in_one_app/code.html','/app'],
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
        const contactHandled = await handleContactRoute(req, res, { db, pathname: url.pathname, searchParams: url.searchParams, readBody, getUser: requireUser, rateLimit, json });
        if (contactHandled) return;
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
      if (/^\/playnation_all_in_one_app\/components\/[a-z0-9._-]+\.(?:css|js)$/i.test(pathname)) {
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
      res.writeHead(status, { 'Content-Type': mime[extname(file).toLowerCase()] || 'application/octet-stream' });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).pipe(res);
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
