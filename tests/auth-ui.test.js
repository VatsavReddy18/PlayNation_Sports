import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApplication } from '../server.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));

describe('PlayNation authentication pages and flow', () => {
  let directory;
  let app;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-auth-ui-'));
    app = createApplication({ dbPath: join(directory, 'auth.sqlite') });
  });

  afterEach(async () => {
    app.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('clean auth routes serve the matching forms and their shared script loads', async () => {
    const client = request(app.server);
    const [login, signup, shell, styles] = await Promise.all([
      client.get('/login'), client.get('/signup'),
      client.get('/playnation_all_in_one_app/components/playnation-shell.js'),
      client.get('/playnation_all_in_one_app/components/baseline.css')
    ]);

    expect(login.status).toBe(200);
    expect(login.text).toContain('src="/playnation_all_in_one_app/components/playnation-shell.js"');
    expect(login.text).toContain('id="login-form"');
    expect(login.text).toContain("document.getElementById('login-email')");
    expect(login.text).toContain("document.getElementById('login-password')");
    expect(login.text).toContain("fetch('/api/auth/login'");
    expect(login.text).toContain('JSON.stringify({ email, password, remember })');
    expect(signup.status).toBe(200);
    expect(signup.text).toContain('src="/playnation_all_in_one_app/components/playnation-shell.js"');
    expect(signup.text).toContain('id="signup-form"');
    expect(signup.text).toContain("document.getElementById('signup-name')");
    expect(signup.text).toContain("fetch('/api/auth/signup'");
    expect(signup.text).toContain('JSON.stringify(payload)');
    expect(signup.text).toContain('signup-role');
    expect(signup.text).toContain('hostTermsAccepted: termsAccepted');
    expect(shell.status).toBe(200);
    expect(shell.headers['content-type']).toMatch(/javascript/);
    expect(styles.status).toBe(200);
    expect(styles.headers['content-type']).toMatch(/css/);
  });

  test('signup, session, logout, and login work end to end', async () => {
    const client = request.agent(app.server);
    const signup = await client.post('/api/auth/signup').send({
      fullName: 'Test Player', phone: '555-0100', email: 'test.player@example.com',
      password: 'correct-horse-8', confirmPassword: 'correct-horse-8', termsAccepted: true
    });
    expect(signup.status).toBe(201);
    expect(signup.body.user).toMatchObject({ fullName: 'Test Player', email: 'test.player@example.com', role: 'player' });
    expect(signup.body.user.password).toBeUndefined();
    expect((await client.get('/api/auth/me')).body.user.id).toBe(signup.body.user.id);

    expect((await client.post('/api/auth/logout')).status).toBe(200);
    expect((await client.get('/api/auth/me')).status).toBe(401);
    const login = await client.post('/api/auth/login').send({ email: 'test.player@example.com', password: 'correct-horse-8' });
    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe(signup.body.user.id);
    expect((await client.get('/api/auth/me')).body.user.email).toBe('test.player@example.com');
  });

  test('auth returns clear validation, duplicate, and credential errors', async () => {
    const client = request(app.server);
    const invalidEmail = await client.post('/api/auth/signup').send({
      fullName: 'Test Player', email: 'not-an-email', password: 'correct-horse-8', termsAccepted: true
    });
    expect(invalidEmail.status).toBe(400);
    expect(invalidEmail.body.error.message).toMatch(/valid email/i);

    const input = { fullName: 'Test Player', email: 'test.player@example.com', password: 'correct-horse-8', termsAccepted: true };
    expect((await client.post('/api/auth/signup').send(input)).status).toBe(201);
    const duplicate = await client.post('/api/auth/signup').send(input);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.message).toMatch(/already exists/i);
    const wrongPassword = await client.post('/api/auth/login').send({ email: input.email, password: 'incorrect-password' });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.message).toMatch(/incorrect/i);
    const unknownEmail = await client.post('/api/auth/login').send({ email: 'missing@example.com', password: 'correct-horse-8' });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.message).toMatch(/incorrect/i);
  });

  test('all clean app routes serve their page, including tournament details', async () => {
    const routes = ['/', '/app', '/login', '/signup', '/discover', '/tournaments/test-event', '/live', '/rankings', '/dashboard', '/host', '/profile', '/host/register'];
    const responses = await Promise.all(routes.map(route => request(app.server).get(route)));
    for (const response of responses) expect(response.status).toBe(200);
  });

  test('rankings route uses the shared shell and accessible demo page', async () => {
    const response = await request(app.server).get('/rankings');
    const css = await readFile(join(projectRoot, 'playnation_all_in_one_app/components/baseline.css'), 'utf8');
    const shell = await request(app.server).get('/playnation_all_in_one_app/components/playnation-shell.js');
    const pageScript = await request(app.server).get('/playnation_all_in_one_app/components/rankings-page.js');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>Rankings | PlayNation</title>');
    expect(response.text).toContain('<h1>Player Rankings</h1>');
    expect(response.text).not.toMatch(/<header\b|<footer\b/i);
    expect(response.text).toContain('src="/playnation_all_in_one_app/components/rankings-page.js"');
    expect(shell.status).toBe(200);
    expect(shell.text).toContain('renderHeader(key,user)');
    expect(shell.text).toContain('renderFooter(user)');
    expect(pageScript.status).toBe(200);
    expect(pageScript.headers['content-type']).toMatch(/javascript/);
    expect(response.text).toContain('role="status"');
    expect(response.text).toContain('id="rank-empty"');
    expect(`${response.text}\n${pageScript.text}`).not.toMatch(/official|verified/i);
    expect(css).toContain('@media (max-width: 1023px)');
    expect(css).toContain('@media (min-width: 1024px)');
  });

  test('signed-out host console hides its private panel behind a sign-in gate', async () => {
    const [response, css] = await Promise.all([
      request(app.server).get('/host'),
      readFile(join(projectRoot, 'playnation_all_in_one_app/components/baseline.css'), 'utf8')
    ]);
    expect(response.status).toBe(200);
    expect(response.text).toContain('id="host-auth-gate"');
    expect(response.text).toContain('data-access="blocked"');
    expect(response.text).toContain('/login?next=/host');
    expect(css).toContain('#host-console-main[data-access="blocked"]');
  });
});
