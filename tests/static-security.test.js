import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApplication } from '../server.mjs';

const protectedPaths = [
  ['/.env', '.env', 'DATABASE_URL'],
  ['/.env.example', '.env.example', 'TOURNAMENT_MAX_FEE_INR_MINOR'],
  ['/server.mjs', 'server.mjs', 'DatabaseSync'],
  ['/package.json', 'package.json', '"scripts"'],
  ['/package-lock.json', 'package-lock.json', '"lockfileVersion"'],
  ['/storage/', 'storage/playnation.sqlite', 'SQLite format 3'],
  ['/migrations/001_host_profiles.sql', 'migrations/001_host_profiles.sql', 'CREATE TABLE host_profiles'],
  ['/tests/', 'tests/auth-api.test.js', 'describe('],
  ['/.git/config', '.git/config', '[core]'],
  ['/src/', 'src/models/tournamentModel.js', 'initializeTournamentSearch'],
  ['/docs/', 'docs/Tournament_Platform_Backend_Plan.pdf', '%PDF-'],
  ['/../server.mjs', 'server.mjs', 'DatabaseSync'],
  ['/%2e%2e/server.mjs', 'server.mjs', 'DatabaseSync'],
  ['/..%2fserver.mjs', 'server.mjs', 'DatabaseSync'],
  ['/playnation_all_in_one_app/components/../../server.mjs', 'server.mjs', 'DatabaseSync']
];

describe('protected project files are not served', () => {
  let directory;
  let app;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-static-security-'));
    app = createApplication({ dbPath: join(directory, 'test.sqlite') });
  });

  afterAll(async () => {
    app?.close();
    await rm(directory, { recursive: true, force: true });
  });

  test.each(protectedPaths)('%s is not exposed', async (url, source, marker) => {
    const response = await request(app.server).get(url);
    console.log(`SECURITY ${url}: ${response.status}`);
    expect([403, 404]).toContain(response.status);
    const body = response.text || '';
    expect(body).not.toContain(marker);
    try {
      const realContent = await readFile(source);
      expect(body).not.toBe(realContent.toString('utf8'));
    } catch {
      expect(body).not.toContain('SQLite format 3');
    }
  });
});
