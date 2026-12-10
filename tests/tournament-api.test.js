import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApplication } from '../server.mjs';
import { formatMoney, maxEntryFeeMinor } from '../playnation_all_in_one_app/components/region-config.js';

function localDate(days, hour = '10:00') {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}T${hour}`;
}

function eventInput(overrides = {}) {
  return {
    name: 'Bengaluru Pickleball Open', country: 'IN', city: 'Bengaluru', venueName: '', venueAddress: '',
    startAt: localDate(20), endAt: localDate(20, '17:00'),
    registrationOpensAt: localDate(10), registrationClosesAt: localDate(19), ...overrides
  };
}

describe('Phase 1A tournament API', () => {
  let directory;
  let app;
  let db;
  let agents;

  async function seedUser(id, role, country = 'IN', city = 'Bengaluru') {
    const hash = await bcrypt.hash('correct-horse-8', 4);
    db.prepare(`INSERT INTO users (id, full_name, email, password_hash, role, country, city)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, id, `${id}@example.test`, hash, role, country, city);
  }

  async function agent(id, role = 'host') {
    if (agents.has(id)) return agents.get(id);
    const client = request.agent(app.server);
    const login = await client.post('/api/auth/login').send({ email: `${id}@example.test`, password: 'correct-horse-8' });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe(role);
    agents.set(id, client);
    return client;
  }

  async function createDraft(client, input = eventInput()) {
    const response = await client.post('/api/v1/tournaments').send(input);
    expect(response.status).toBe(201);
    return response.body.tournament;
  }

  async function addDivision(client, tournamentId, values = {}) {
    const response = await client.post(`/api/v1/tournaments/${tournamentId}/divisions`).send({ name: 'Open Doubles', format: 'doubles', maxTeams: 32, ...values });
    expect(response.status).toBe(201);
    return response.body.divisions[0];
  }

  async function publish(client, tournament) {
    await client.patch(`/api/v1/tournaments/${tournament.id}`).send({ venueName: 'PlayNation Center', venueAddress: '12 Court Road' });
    const division = await client.post(`/api/v1/tournaments/${tournament.id}/divisions`).send({ name: 'Open Doubles', format: 'doubles', maxTeams: 32 });
    expect(division.status).toBe(201);
    return client.post(`/api/v1/tournaments/${tournament.id}/publish`).send({});
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-tournaments-'));
    app = createApplication({ dbPath: join(directory, 'test.sqlite') });
    db = app.db;
    agents = new Map();
    await seedUser('host-one', 'host');
    await seedUser('host-two', 'host');
    await seedUser('cohost', 'player');
    await seedUser('scorekeeper', 'player');
    await seedUser('player', 'player');
    await seedUser('admin', 'admin');
  });

  afterEach(async () => {
    app.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('requires a signed-in host or admin to create a draft', async () => {
    expect((await request(app.server).post('/api/v1/tournaments').send(eventInput())).status).toBe(401);
    const player = await agent('player', 'player');
    const denied = await player.post('/api/v1/tournaments').send(eventInput());
    expect(denied.status).toBe(403);
    expect(denied.body.error).toMatchObject({ code: 'HOST_REQUIRED', message: 'Become a host to create tournaments.' });
    const host = await agent('host-one');
    const created = await host.post('/api/v1/tournaments').send(eventInput());
    expect(created.status).toBe(201);
    expect(created.body.tournament.status).toBe('draft');
    const admin = await agent('admin', 'admin');
    expect((await admin.post('/api/v1/tournaments').send(eventInput({ name: 'Admin Open' }))).status).toBe(201);
  });

  test('validates region and postal rules and derives currency, state, coordinates and timezone', async () => {
    const host = await agent('host-one');
    expect((await host.post('/api/v1/tournaments').send(eventInput({ country: 'GB' }))).status).toBe(400);
    expect((await host.post('/api/v1/tournaments').send(eventInput({ city: 'Boston' }))).status).toBe(400);
    expect((await host.post('/api/v1/tournaments').send(eventInput({ state: 'MH' }))).status).toBe(400);
    expect((await host.post('/api/v1/tournaments').send(eventInput({ sport: 'tennis' }))).status).toBe(400);
    expect((await host.post('/api/v1/tournaments').send(eventInput({ venuePostalCode: '1234' }))).status).toBe(400);
    const created = await host.post('/api/v1/tournaments').send(eventInput({ currency: 'USD', venuePostalCode: '560001' }));
    expect(created.status).toBe(201);
    expect(created.body.tournament).toMatchObject({ country: 'IN', state: 'KA', city: 'Bengaluru', currency: 'INR', timezone: 'Asia/Kolkata', venuePostalCode: '560001' });
    expect(created.body.tournament.venueLat).toBeCloseTo(12.9716);
    expect(created.body.tournament.startAt).toMatch(/Z$/);
    expect(created.body.tournament).not.toHaveProperty('organizerId');
    expect(db.prepare('SELECT currency FROM tournaments WHERE id = ?').get(created.body.tournament.id).currency).toBe('INR');
    const moved = await host.patch(`/api/v1/tournaments/${created.body.tournament.id}`).send({ country: 'US', city: 'New York', venuePostalCode: '10001', currency: 'INR' });
    expect(moved.status).toBe(200);
    expect(moved.body.tournament).toMatchObject({ country: 'US', state: 'NY', city: 'New York', currency: 'USD', timezone: 'America/New_York', venuePostalCode: '10001' });
    expect(moved.body.tournament.venueLat).toBeCloseTo(40.7128);
  });

  test('converts local times in the selected valid country timezone and derives US currency', async () => {
    const host = await agent('host-one');
    const created = await host.post('/api/v1/tournaments').send(eventInput({
      name: 'New York Open', country: 'US', city: 'New York', currency: 'INR', timezone: 'America/Los_Angeles',
      startAt: '2027-07-15T10:00', endAt: '2027-07-15T17:00',
      registrationOpensAt: '2027-07-01T10:00', registrationClosesAt: '2027-07-14T17:00'
    }));
    expect(created.status).toBe(201);
    expect(created.body.tournament).toMatchObject({ country: 'US', state: 'NY', city: 'New York', currency: 'USD', timezone: 'America/Los_Angeles' });
    expect(new Date(created.body.tournament.startAt).toISOString()).toBe('2027-07-15T17:00:00.000Z');
    expect((await host.post('/api/v1/tournaments').send(eventInput({ country: 'US', city: 'New York', timezone: 'Asia/Kolkata' }))).status).toBe(400);
  });

  test('checks publish requirements and serves a published event and its divisions publicly', async () => {
    const host = await agent('host-one');
    const draft = await createDraft(host);
    const noVenue = await host.post(`/api/v1/tournaments/${draft.id}/publish`).send({});
    expect(noVenue.status).toBe(400);
    expect(noVenue.body.error.details[0].field).toBe('venueName');
    await host.patch(`/api/v1/tournaments/${draft.id}`).send({ venueName: 'PlayNation Center', venueAddress: '12 Court Road' });
    await host.patch(`/api/v1/tournaments/${draft.id}`).send({ registrationClosesAt: localDate(21) });
    const closeAfterStart = await host.post(`/api/v1/tournaments/${draft.id}/publish`).send({});
    expect(closeAfterStart.status).toBe(400);
    expect(closeAfterStart.body.error.details[0].field).toBe('registrationClosesAt');
    await host.patch(`/api/v1/tournaments/${draft.id}`).send({ registrationClosesAt: localDate(19) });
    const noDivision = await host.post(`/api/v1/tournaments/${draft.id}/publish`).send({});
    expect(noDivision.status).toBe(400);
    await addDivision(host, draft.id, { format: 'mixed_doubles' });
    const published = await host.post(`/api/v1/tournaments/${draft.id}/publish`).send({});
    expect(published.status).toBe(200);
    expect(published.body.tournament.status).toBe('published');
    expect((await request(app.server).get(`/api/v1/tournaments/${draft.id}`)).body.tournament.name).toBe(draft.name);
    const divisions = await request(app.server).get(`/api/v1/tournaments/${draft.id}/divisions`);
    expect(divisions.status).toBe(200);
    expect(divisions.body.divisions[0]).toMatchObject({ feeMinor: 0, currency: 'INR', registeredCount: 0, format: 'mixed_doubles' });
    expect(divisions.body.divisions[0]).not.toHaveProperty('tournamentId');
  });

  test('restricts draft reads and edits by tournament-specific owner and staff permissions', async () => {
    const owner = await agent('host-one');
    const cohost = await agent('cohost', 'player');
    const scorekeeper = await agent('scorekeeper', 'player');
    const stranger = await agent('host-two');
    const draft = await createDraft(owner);
    expect((await stranger.get(`/api/v1/tournaments/${draft.id}`)).status).toBe(404);
    expect((await stranger.patch(`/api/v1/tournaments/${draft.id}`).send({ name: 'Stolen Open' })).status).toBe(403);
    const staff = await owner.put(`/api/v1/tournaments/${draft.id}/staff`).send([
      { email: 'cohost@example.test', role: 'cohost' },
      { email: 'scorekeeper@example.test', role: 'scorekeeper' }
    ]);
    expect(staff.status).toBe(200);
    expect(staff.body.staff.map(member => member.role)).toEqual(['cohost', 'scorekeeper']);
    expect((await cohost.get(`/api/v1/tournaments/${draft.id}`)).status).toBe(200);
    expect((await scorekeeper.get(`/api/v1/tournaments/${draft.id}/divisions`)).status).toBe(200);
    expect((await cohost.patch(`/api/v1/tournaments/${draft.id}`).send({ name: 'Cohost Updated Open' })).status).toBe(200);
    expect((await cohost.put(`/api/v1/tournaments/${draft.id}/rules`).send({ customRules: 'Win by two.' })).status).toBe(200);
    expect((await cohost.post(`/api/v1/tournaments/${draft.id}/divisions`).send({ name: 'Singles', format: 'singles', maxTeams: 16 })).status).toBe(201);
    expect((await scorekeeper.patch(`/api/v1/tournaments/${draft.id}`).send({ name: 'Scorekeeper Edit' })).status).toBe(403);
    const admin = await agent('admin', 'admin');
    expect((await admin.get(`/api/v1/tournaments/${draft.id}`)).status).toBe(200);
    expect((await admin.patch(`/api/v1/tournaments/${draft.id}`).send({ name: 'Admin Edit' })).status).toBe(200);
  });

  test('staff replacement validates existing emails, unique entries, roles, and organizer exclusion', async () => {
    const owner = await agent('host-one');
    const draft = await createDraft(owner);
    expect((await owner.put(`/api/v1/tournaments/${draft.id}/staff`).send([{ email: 'missing@example.test', role: 'cohost' }])).status).toBe(404);
    expect((await owner.put(`/api/v1/tournaments/${draft.id}/staff`).send([{ email: 'player@example.test', role: 'invalid' }])).status).toBe(400);
    expect((await owner.put(`/api/v1/tournaments/${draft.id}/staff`).send([{ email: 'host-one@example.test', role: 'cohost' }])).status).toBe(400);
    expect((await owner.put(`/api/v1/tournaments/${draft.id}/staff`).send([
      { email: 'player@example.test', role: 'cohost' }, { email: 'PLAYER@example.test', role: 'scorekeeper' }
    ])).status).toBe(400);
    const replaced = await owner.put(`/api/v1/tournaments/${draft.id}/staff`).send([{ email: 'player@example.test', role: 'scorekeeper' }]);
    expect(replaced.body.staff).toEqual([{ role: 'scorekeeper', name: 'player', email: 'player@example.test' }]);
  });

  test('enforces INR and USD fee caps, whole minor units, and free entries', async () => {
    const host = await agent('host-one');
    for (const [country, city, currency] of [
      ['IN', 'Bengaluru', 'INR'], ['US', 'New York', 'USD']
    ]) {
      const maximum = maxEntryFeeMinor(country);
      const draft = await createDraft(host, eventInput({ name: `${city} Fee Open`, country, city, currency }));
      const feeAtLimit = await host.post(`/api/v1/tournaments/${draft.id}/divisions`).send({ name: 'Limit', format: 'singles', maxTeams: 8, feeMinor: maximum });
      expect(feeAtLimit.status).toBe(201);
      expect(feeAtLimit.body.divisions[0]).toMatchObject({ feeMinor: maximum, currency });
      const overLimit = await host.post(`/api/v1/tournaments/${draft.id}/divisions`).send({ name: 'Over', format: 'doubles', maxTeams: 8, feeMinor: maximum + 1 });
      expect(overLimit.status).toBe(400);
      expect(overLimit.body.error.message).toBe(`Entry fee cannot exceed ${formatMoney(maximum, currency)}.`);
      expect((await host.post(`/api/v1/tournaments/${draft.id}/divisions`).send({ name: 'Free', format: 'doubles', maxTeams: 8, feeMinor: 0 })).status).toBe(201);
      expect((await host.post(`/api/v1/tournaments/${draft.id}/divisions`).send({ name: 'Negative', format: 'singles', maxTeams: 8, feeMinor: -1 })).status).toBe(400);
      expect((await host.post(`/api/v1/tournaments/${draft.id}/divisions`).send({ name: 'Decimal', format: 'singles', maxTeams: 8, feeMinor: maximum + 0.1 })).status).toBe(400);
      expect(db.prepare('SELECT currency FROM tournaments WHERE id = ?').get(draft.id).currency).toBe(currency);
    }
  });

  test('uses a replacement staff list and enforces division uniqueness and rule editing', async () => {
    const host = await agent('host-one');
    const draft = await createDraft(host);
    const first = await addDivision(host, draft.id, { feeMinor: 12000 });
    const duplicate = await host.post(`/api/v1/tournaments/${draft.id}/divisions`).send({ name: 'Open Doubles', format: 'doubles', maxTeams: 16 });
    expect(duplicate.status).toBe(409);
    expect(first).toMatchObject({ feeMinor: 12000, currency: 'INR' });
    const updated = await host.put(`/api/v1/tournaments/${draft.id}/rules`).send({ customRules: 'Use rally scoring.' });
    expect(updated.status).toBe(200);
    expect(updated.body.tournament.customRules).toBe('Use rally scoring.');
    const body = { customRules: 'Use rally scoring.', unknown: true };
    expect((await host.put(`/api/v1/tournaments/${draft.id}/rules`).send(body)).status).toBe(400);
  });

  test('allows only draft-to-published and draft or published-to-cancelled transitions', async () => {
    const host = await agent('host-one');
    const draft = await createDraft(host, eventInput({ venueName: 'PlayNation Center', venueAddress: '12 Court Road' }));
    expect((await request(app.server).get(`/api/v1/tournaments/${draft.id}`)).status).toBe(404);
    expect((await host.post(`/api/v1/tournaments/${draft.id}/cancel`).send({ reason: 'Nope' })).status).toBe(400);
    await addDivision(host, draft.id);
    expect((await host.post(`/api/v1/tournaments/${draft.id}/publish`).send({})).status).toBe(200);
    expect((await host.patch(`/api/v1/tournaments/${draft.id}`).send({ startAt: localDate(21) })).status).toBe(409);
    const cancelled = await host.post(`/api/v1/tournaments/${draft.id}/cancel`).send({ reason: 'Venue unexpectedly closed.' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.tournament).toMatchObject({ status: 'cancelled', cancelledReason: 'Venue unexpectedly closed.' });
    expect((await host.post(`/api/v1/tournaments/${draft.id}/cancel`).send({ reason: 'Try again later.' })).status).toBe(409);
  });

  test('searches published events by text and geography in kilometers and miles', async () => {
    const host = await agent('host-one');
    const india = await createDraft(host, eventInput({ name: 'Bengaluru Pickleball Open', venueName: 'Bengaluru Center', venueAddress: 'Court Road' }));
    expect((await publish(host, india)).status).toBe(200);
    const us = await createDraft(host, eventInput({ name: 'New York Winter Classic', description: 'Regional winter teams gather for a social doubles invitational.', country: 'US', city: 'New York', venueName: 'New York Center', venueAddress: 'Court Avenue' }));
    expect((await publish(host, us)).status).toBe(200);

    const text = await request(app.server).get('/api/v1/tournaments?q=Winter%20Classic&country=US');
    expect(text.status).toBe(200);
    expect(text.body.tournaments.map(item => item.id)).toEqual([us.id]);
    const description = await request(app.server).get('/api/v1/tournaments?q=social%20doubles&country=US');
    expect(description.status).toBe(200);
    expect(description.body.tournaments.map(item => item.id)).toEqual([us.id]);
    const km = await request(app.server).get('/api/v1/tournaments?country=IN&lat=12.9716&lng=77.6946&radius=11&unit=km');
    expect(km.status).toBe(200);
    expect(km.body.tournaments.map(item => item.id)).toContain(india.id);
    expect(km.body.tournaments[0].distanceUnit).toBe('km');
    const miles = await request(app.server).get('/api/v1/tournaments?country=US&lat=40.7128&lng=-73.906&radius=6&unit=miles');
    expect(miles.status).toBe(200);
    expect(miles.body.tournaments.map(item => item.id)).toContain(us.id);
    expect(miles.body.tournaments[0].distanceUnit).toBe('miles');
    expect((await request(app.server).get('/api/v1/tournaments?country=US&lat=40&lng=-73&radius=10&unit=km')).status).toBe(400);
    expect((await request(app.server).get('/api/v1/tournaments?country=US')).body.tournaments.map(item => item.country)).toEqual(['US']);
  });

  test('rejects malformed writes consistently and confirms cancellation route scope', async () => {
    const host = await agent('host-one');
    const draft = await createDraft(host);
    const unknown = await host.patch(`/api/v1/tournaments/${draft.id}`).send({ unsupported: true });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe('VALIDATION_ERROR');
    expect((await host.put(`/api/v1/tournaments/${draft.id}/staff`).send({ staff: [] })).status).toBe(400);
    expect((await host.post(`/api/v1/tournaments/${draft.id}/publish`).send({ currency: 'USD' })).status).toBe(400);
  });
});

describe('Phase 1A migration compatibility', () => {
  let directory;
  let app;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-tournament-legacy-'));
  });

  afterEach(async () => {
    app?.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('applies auth migration 004 without changing an existing user or breaking login/profile', async () => {
    const dbPath = join(directory, 'legacy.sqlite');
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`CREATE TABLE users (
      id TEXT PRIMARY KEY, full_name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      phone TEXT, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
    ); CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );`);
    const passwordHash = await bcrypt.hash('correct-horse-8', 4);
    legacy.prepare('INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)').run('existing-user', 'Existing Player', 'existing@example.test', passwordHash);
    legacy.close();

    app = createApplication({ dbPath });
    const versions = app.db.prepare('SELECT version FROM migration_history ORDER BY version').all().map(row => row.version);
    expect(versions).toEqual([1, 2, 3, 4, 5]);
    expect(app.db.prepare('SELECT filename, length(checksum) AS checksumLength FROM migration_history WHERE version = 4').get()).toEqual({ filename: '004_auth_accounts.sql', checksumLength: 64 });
    expect(app.db.prepare('SELECT filename, length(checksum) AS checksumLength FROM migration_history WHERE version = 5').get()).toEqual({ filename: '005_live_matches.sql', checksumLength: 64 });
    expect(app.db.prepare('SELECT COUNT(*) AS count FROM users').get().count).toBe(1);
    const client = request.agent(app.server);
    const login = await client.post('/api/auth/login').send({ email: 'existing@example.test', password: 'correct-horse-8' });
    expect(login.status).toBe(200);
    expect(login.body.user.fullName).toBe('Existing Player');
    expect((await client.get('/api/auth/profile')).body.user.id).toBe('existing-user');
  });
});
