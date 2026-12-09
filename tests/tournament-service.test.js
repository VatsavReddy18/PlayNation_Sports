import { createApplication } from '../server.mjs';
import { canManage, canReadTournament, canScore, requireTournamentOwner } from '../src/services/tournamentPermissions.js';
import { localDateTimeToUtc, createTournament, validateEntryFee, validateTournamentPostalCode, validateTournamentRegion } from '../src/services/tournamentService.js';
import { maxEntryFeeMinor, timezoneFor } from '../playnation_all_in_one_app/components/region-config.js';

function insertUser(db, id, role) {
  db.prepare(`INSERT INTO users (id, full_name, email, password_hash, role, country, city)
    VALUES (?, ?, ?, 'test-hash', ?, 'IN', 'Bengaluru')`).run(id, id, `${id}@example.test`, role);
  return { id, role };
}

function localDate(days, hour) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}T${hour}:00`;
}

describe('Phase 1A tournament service and permission helpers', () => {
  let app;
  let db;
  let owner;
  let otherHost;
  let player;
  let admin;

  beforeEach(() => {
    app = createApplication({ dbPath: ':memory:' });
    db = app.db;
    owner = insertUser(db, 'owner', 'host');
    otherHost = insertUser(db, 'other-host', 'host');
    player = insertUser(db, 'player', 'player');
    admin = insertUser(db, 'admin', 'admin');
  });

  afterEach(() => app.close());

  test('converts local tournament time using each configured city timezone', () => {
    expect(localDateTimeToUtc('2027-01-15T10:00', 'Asia/Kolkata')).toBe('2027-01-15T04:30:00.000Z');
    expect(localDateTimeToUtc('2027-01-15T10:00', 'America/New_York')).toBe('2027-01-15T15:00:00.000Z');
    expect(localDateTimeToUtc('2027-07-15T10:00', 'America/New_York')).toBe('2027-07-15T14:00:00.000Z');
  });

  test('validates calendar times, city/state/country, configured timezones and postal rules', () => {
    expect(() => localDateTimeToUtc('2027-02-30T10:00', 'Asia/Kolkata')).toThrow(/real calendar date/);
    expect(() => localDateTimeToUtc('2027-03-14T02:30', 'America/New_York')).toThrow(/does not exist/);
    expect(validateTournamentRegion('IN', 'Bengaluru', 'KA').cityConfig.state).toBe('KA');
    expect(validateTournamentRegion('US', 'Boston', 'NY').error).toMatch(/matches the selected city/);
    expect(validateTournamentRegion('GB', 'London', null).field).toBe('country');
    expect(validateTournamentRegion('IN', 'Boston', null).field).toBe('city');
    expect(timezoneFor('US', 'America/Los_Angeles')).toBe('America/Los_Angeles');
    expect(timezoneFor('IN', 'America/New_York')).toBeNull();
    expect(validateTournamentPostalCode('560001', 'IN')).toBe(true);
    expect(validateTournamentPostalCode('12345-6789', 'US')).toBe(true);
    expect(validateTournamentPostalCode('56001', 'IN')).toBe(false);
    expect(validateTournamentPostalCode('1234', 'US')).toBe(false);
  });

  test('uses fee caps from shared region config and supports minor-unit environment overrides', () => {
    expect(maxEntryFeeMinor('IN', {})).toBe(5_000_000);
    expect(maxEntryFeeMinor('US', {})).toBe(100_000);
    expect(maxEntryFeeMinor('IN', { TOURNAMENT_MAX_FEE_INR_MINOR: '2500000' })).toBe(2_500_000);
    expect(validateEntryFee(0, 'IN')).toBe(0);
    expect(validateEntryFee(5_000_000, 'IN')).toBe(5_000_000);
    expect(() => validateEntryFee(5_000_001, 'IN', {})).toThrow('Entry fee cannot exceed ₹50,000.');
  });

  test('uses region config for country, state, city, currency, coordinates and timezone', () => {
    const startAt = localDate(20, '10:00');
    const endAt = localDate(20, '17:00');
    const tournament = createTournament(db, owner, {
      name: 'Bengaluru Open', country: 'IN', city: 'Bengaluru', startAt, endAt,
      currency: 'USD', timezone: 'Asia/Kolkata'
    });
    expect(tournament).toMatchObject({ country: 'IN', state: 'KA', city: 'Bengaluru', currency: 'INR', timezone: 'Asia/Kolkata' });
    expect(tournament.venueLat).toBeCloseTo(12.9716);
    expect(tournament.venueLng).toBeCloseTo(77.5946);
  });

  test('organizers, cohosts and admins manage; scorekeepers score but cannot edit; draft access stays scoped', () => {
    const tournament = createTournament(db, owner, {
      name: 'Bengaluru Open', country: 'IN', city: 'Bengaluru',
      startAt: localDate(20, '10:00'), endAt: localDate(20, '17:00')
    });
    const scope = { organizerId: owner.id };
    expect(canManage(owner, scope)).toBe(true);
    expect(canManage(otherHost, scope)).toBe(false);
    expect(canManage(player, scope, 'cohost')).toBe(true);
    expect(canManage(player, scope, 'scorekeeper')).toBe(false);
    expect(canScore(player, scope, 'scorekeeper')).toBe(true);
    expect(canScore(otherHost, scope)).toBe(false);
    expect(canManage(admin, scope)).toBe(true);
    expect(canReadTournament(db, player, tournament.id)).toBe(false);
    db.prepare('INSERT INTO tournament_staff (tournament_id, user_id, role) VALUES (?, ?, ?)').run(tournament.id, player.id, 'scorekeeper');
    expect(canReadTournament(db, player, tournament.id)).toBe(true);
    expect(() => requireTournamentOwner(db, admin, tournament.id)).not.toThrow();
  });
});
