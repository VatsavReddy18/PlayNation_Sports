import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApplication } from '../server.mjs';
import { formatDistance, formatMoney, formatPostalCode, regionConfig, validatePhone, validatePostalCode } from '../playnation_all_in_one_app/components/region-config.js';

describe('India and United States region support', () => {
  let directory;
  let app;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-region-'));
    app = createApplication({ dbPath: join(directory, 'test.sqlite') });
  });
  afterEach(async () => { app?.close(); await rm(directory, { recursive: true, force: true }); });

  test('country formatting and validation use integer minor units and retain postal rules', () => {
    expect(validatePostalCode('560001', 'IN')).toBe(true);
    expect(validatePostalCode('12345-6789', 'US')).toBe(true);
    expect(formatPostalCode('123456789', 'US')).toBe('12345-6789');
    expect(validatePhone('+91 98765 43210', 'IN')).toBe(true);
    expect(validatePhone('+1 (212) 555-0100', 'US')).toBe(true);
    expect(formatMoney(10295000, 'INR')).toContain('1,02,950');
    expect(formatMoney(123450, 'USD')).toContain('1,234.50');
    expect(formatDistance(10, 'US')).toContain('miles');
    expect(regionConfig.cities.IN.length).toBeGreaterThan(0);
    expect(regionConfig.cities.US.length).toBeGreaterThan(0);
  });

  test('public region endpoint and signup validate country, state and city without postal data', async () => {
    const regions = await request(app.server).get('/api/v1/regions');
    expect(regions.status).toBe(200);
    expect(regions.body.countries.IN.currency).toBe('INR');
    expect(regions.body.countries.US.currency).toBe('USD');
    const invalid = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Region Player', email: 'bad@example.com', password: 'correct-horse-8', termsAccepted: true,
      country: 'IN', state: 'KA', city: 'New York'
    });
    expect(invalid.status).toBe(400);
    const valid = await request(app.server).post('/api/auth/signup').send({
      fullName: 'Region Player', email: 'player@example.com', password: 'correct-horse-8', termsAccepted: true,
      country: 'US', state: 'NY', city: 'New York'
    });
    expect(valid.status).toBe(201);
    expect(valid.body.user).toMatchObject({ country: 'US', city: 'New York' });
    expect(valid.body.user).not.toHaveProperty('postalCode');
    expect(app.db.prepare('PRAGMA table_info(users)').all().some(column => column.name.toLowerCase().includes('postal'))).toBe(false);
  });
});
