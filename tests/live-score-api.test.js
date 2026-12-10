import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApplication } from '../server.mjs';

function localDate(days, hour = '10:00') {
  const date = new Date(Date.now() + days * 86_400_000);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}T${hour}`;
}

describe('live score API', () => {
  let directory;
  let app;
  let clients;
  let indiaTournamentId;

  async function seedUser(id, role) {
    const hash = await bcrypt.hash('correct-horse-8', 4);
    app.db.prepare('INSERT INTO users (id, full_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(id, id, `${id}@example.test`, hash, role);
  }

  async function client(id) {
    if (clients.has(id)) return clients.get(id);
    const agent = request.agent(app.server);
    const response = await agent.post('/api/auth/login').send({ email: `${id}@example.test`, password: 'correct-horse-8' });
    expect(response.status).toBe(200);
    clients.set(id, agent);
    return agent;
  }

  async function createMatch(hostId, country, city, matchId) {
    const host = await client(hostId);
    const created = await host.post('/api/v1/tournaments').send({
      name: `${city} Pickleball Open`, country, city, venueName: 'PlayNation Demo Courts', venueAddress: '1 Court Way',
      startAt: localDate(30), endAt: localDate(30, '17:00'), registrationOpensAt: localDate(20), registrationClosesAt: localDate(29)
    });
    expect(created.status).toBe(201);
    const tournament = created.body.tournament;
    const divisionResponse = await host.post(`/api/v1/tournaments/${tournament.id}/divisions`).send({ name: 'Open Doubles', format: 'doubles', maxTeams: 16 });
    expect(divisionResponse.status).toBe(201);
    const publish = await host.post(`/api/v1/tournaments/${tournament.id}/publish`).send({});
    expect(publish.status).toBe(200);
    app.db.prepare(`INSERT INTO live_matches
      (id, tournament_id, division_id, court_label, team_a, team_b, score_a, score_b, sets_a, sets_b)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0, 'Sets: 0', 'Sets: 0')`)
      .run(matchId, tournament.id, divisionResponse.body.divisions[0].id, `Court 1 · ${city}`, 'Team A', 'Team B');
    return { host, tournament };
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-live-score-'));
    app = createApplication({ dbPath: join(directory, 'test.sqlite') });
    clients = new Map();
    indiaTournamentId = null;
    await seedUser('india-host', 'host');
    await seedUser('us-host', 'host');
    await seedUser('other-host', 'host');
    await seedUser('player-user', 'player');
    indiaTournamentId = (await createMatch('india-host', 'IN', 'Bengaluru', 'india-demo-match')).tournament.id;
    await createMatch('us-host', 'US', 'New York', 'us-demo-match');
  });

  afterEach(async () => {
    app.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('public reads are region scoped and refreshable from persisted rows', async () => {
    const india = await request(app.server).get('/api/v1/live/matches?country=IN');
    const usa = await request(app.server).get('/api/v1/live/matches?country=US');
    expect(india.status).toBe(200);
    expect(india.body.matches.map(match => match.id)).toEqual(['india-demo-match']);
    expect(usa.body.matches.map(match => match.id)).toEqual(['us-demo-match']);
    expect(india.body.matches[0].canEdit).toBe(false);
    expect(usa.body.matches[0].canEdit).toBe(false);
  });

  test('only the tournament host can change a score and scores never become negative', async () => {
    const player = await client('player-user');
    const denied = await player.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'a', delta: 1 });
    expect(denied.status).toBe(403);
    const otherHost = await client('other-host');
    expect((await otherHost.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'a', delta: 1 })).status).toBe(403);
    const host = await client('india-host');
    const up = await host.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'a', delta: 1 });
    expect(up.status).toBe(200);
    expect(up.body.match.scoreA).toBe(1);
    const down = await host.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'a', delta: -1 });
    expect(down.body.match.scoreA).toBe(0);
    const underZero = await host.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'a', delta: -1 });
    expect(underZero.body.match.scoreA).toBe(0);
    const refreshed = await request(app.server).get('/api/v1/live/matches?country=IN');
    expect(refreshed.body.matches[0].scoreA).toBe(0);
  });

  test('assigned scorekeepers may edit while players cannot claim score controls', async () => {
    const player = await client('player-user');
    app.db.prepare("INSERT INTO tournament_staff (tournament_id, user_id, role) VALUES (?, ?, 'scorekeeper')")
      .run(indiaTournamentId, 'player-user');
    const listing = await player.get('/api/v1/live/matches?country=IN');
    expect(listing.body.matches[0].canEdit).toBe(true);
    const changed = await player.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'b', delta: 1 });
    expect(changed.status).toBe(200);
    expect(changed.body.match.scoreB).toBe(1);
  });

  test('rejects invalid deltas and validates the country filter', async () => {
    const host = await client('india-host');
    expect((await host.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'a', delta: 3 })).status).toBe(400);
    expect((await request(app.server).get('/api/v1/live/matches?country=CA')).status).toBe(400);
  });

  test('score resets require an authorized host and final matches cannot be edited', async () => {
    const host = await client('india-host');
    await host.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'b', delta: 1 });
    const reset = await host.post('/api/v1/live/matches/india-demo-match/reset').send({ side: 'b' });
    expect(reset.status).toBe(200);
    expect(reset.body.match.scoreB).toBe(0);
    const final = await host.post('/api/v1/live/matches/india-demo-match/finalize').send({});
    expect(final.status).toBe(200);
    expect(final.body.match.status).toBe('FINAL');
    expect((await host.patch('/api/v1/live/matches/india-demo-match/score').send({ side: 'a', delta: 1 })).status).toBe(409);
    const refreshed = await request(app.server).get('/api/v1/live/matches?country=IN');
    expect(refreshed.body.matches[0].status).toBe('FINAL');
  });
});
