import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createApplication } from '../server.mjs';
import { cityFor, countryFor } from '../playnation_all_in_one_app/components/region-config.js';
import { localDateTimeToUtc } from '../src/services/tournamentService.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data when NODE_ENV=production.');
  process.exitCode = 1;
} else {
  const app = createApplication();
  try {
    const db = app.db;
    const email = 'demo.host@playnation.local';
    let host = db.prepare('SELECT id, role FROM users WHERE email = ?').get(email);
    let generatedPassword = null;
    if (host && host.role !== 'host') throw new Error(`${email} already exists but is not a host account; no account was changed.`);
    if (!host) {
      const password = process.env.DEMO_HOST_PASSWORD || (generatedPassword = randomBytes(18).toString('base64url'));
      const hash = await bcrypt.hash(password, 12);
      host = { id: randomUUID(), role: 'host' };
      const now = new Date().toISOString();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare(`INSERT INTO users (id, full_name, email, password_hash, role, country, city)
          VALUES (?, 'PlayNation Demo Host', ?, ?, 'host', 'IN', 'Bengaluru')`).run(host.id, email, hash);
        db.prepare(`INSERT INTO host_profiles
          (user_id, organisation_name, organisation_type, city, country, state, sports, phone, terms_accepted_at)
          VALUES (?, 'PlayNation Demo Host', 'organisation', 'Bengaluru', 'IN', 'KA', '["Pickleball"]', '+91 98765 43210', ?)`)
          .run(host.id, now);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }

    const demoEvents = [
      { id: 'demo-in-bengaluru-open', name: 'Bengaluru Pickleball Open', country: 'IN', city: 'Bengaluru', days: 18 },
      { id: 'demo-in-mumbai-classic', name: 'Mumbai Pickleball Classic', country: 'IN', city: 'Mumbai', days: 32 },
      { id: 'demo-in-hyderabad-cup', name: 'Hyderabad Pickleball Cup', country: 'IN', city: 'Hyderabad', days: 46 },
      { id: 'demo-us-new-york-open', name: 'New York Pickleball Open', country: 'US', city: 'New York', days: 20 },
      { id: 'demo-us-los-angeles-classic', name: 'Los Angeles Pickleball Classic', country: 'US', city: 'Los Angeles', days: 34 },
      { id: 'demo-us-chicago-cup', name: 'Chicago Pickleball Cup', country: 'US', city: 'Chicago', days: 48 }
    ];
    const insertTournament = db.prepare(`INSERT INTO tournaments
      (id, organizer_id, name, description, sport, event_type, status, country, state, city, currency, timezone,
       venue_name, venue_address, venue_postal_code, venue_lat, venue_lng, start_at, end_at,
       registration_opens_at, registration_closes_at, custom_rules, published_at)
      VALUES (@id, @organizerId, @name, @description, 'pickleball', 'tournament', 'published', @country, @state, @city, @currency, @timezone,
       @venueName, @venueAddress, NULL, @venueLat, @venueLng, @startAt, @endAt, @registrationOpensAt, @registrationClosesAt, '', datetime('now'))`);
    const insertDivision = db.prepare(`INSERT INTO divisions
      (id, tournament_id, name, format, skill_level, min_age, fee_minor, max_teams, scoring_rules)
      VALUES (?, ?, ?, ?, 'open', NULL, ?, 32, '{}')`);
    const insertLiveMatch = db.prepare(`INSERT OR IGNORE INTO live_matches
      (id, tournament_id, division_id, court_label, team_a, team_b, score_a, score_b, sets_a, sets_b, game_label, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'GAME 2 · TO 11', 'LIVE')`);
    let created = 0;
    for (const event of demoEvents) {
      const existing = db.prepare('SELECT organizer_id FROM tournaments WHERE id = ?').get(event.id);
      if (existing && existing.organizer_id !== host.id) throw new Error(`Demo tournament id ${event.id} already belongs to another organizer.`);
      const config = countryFor(event.country);
      const city = cityFor(event.country, event.city);
      const day = new Date(Date.now() + event.days * 24 * 60 * 60 * 1000);
      const localDate = `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, '0')}-${String(day.getUTCDate()).padStart(2, '0')}`;
      const startsAt = localDateTimeToUtc(`${localDate}T09:00`, city.timezone || config.defaultTimezone);
      const endsAt = localDateTimeToUtc(`${localDate}T17:00`, city.timezone || config.defaultTimezone);
      const openLocalDate = new Date(day.getTime() - 14 * 24 * 60 * 60 * 1000);
      const openDate = `${openLocalDate.getUTCFullYear()}-${String(openLocalDate.getUTCMonth() + 1).padStart(2, '0')}-${String(openLocalDate.getUTCDate()).padStart(2, '0')}`;
      const registrationOpensAt = localDateTimeToUtc(`${openDate}T09:00`, city.timezone || config.defaultTimezone);
      const closeLocalDate = new Date(day.getTime() - 1 * 24 * 60 * 60 * 1000);
      const closeDate = `${closeLocalDate.getUTCFullYear()}-${String(closeLocalDate.getUTCMonth() + 1).padStart(2, '0')}-${String(closeLocalDate.getUTCDate()).padStart(2, '0')}`;
      const registrationClosesAt = localDateTimeToUtc(`${closeDate}T17:00`, city.timezone || config.defaultTimezone);

      db.exec('BEGIN IMMEDIATE');
      try {
        if (!existing) {
          insertTournament.run({
            id: event.id, organizerId: host.id, name: event.name,
            description: 'Demo event for the PlayNation tournament platform.', country: event.country,
            state: city.state, city: city.name, currency: config.currency,
            timezone: city.timezone || config.defaultTimezone,
            venueName: `${city.name} Pickleball Center`, venueAddress: `1 Sports Avenue, ${city.name}`,
            venueLat: city.latitude, venueLng: city.longitude, startAt: startsAt, endAt: endsAt,
            registrationOpensAt, registrationClosesAt
          });
          created += 1;
        }
        for (const [suffix, name, format, feeMinor] of [
          ['singles', 'Open Singles', 'singles', event.country === 'IN' ? 50000 : 5000],
          ['doubles', 'Open Doubles', 'doubles', event.country === 'IN' ? 80000 : 8000]
        ]) {
          const divisionId = `${event.id}-${suffix}`;
          const existingDivision = db.prepare('SELECT tournament_id FROM divisions WHERE id = ?').get(divisionId);
          if (existingDivision && existingDivision.tournament_id !== event.id) throw new Error(`Demo division ${divisionId} is already used by another tournament.`);
          if (!existingDivision) insertDivision.run(divisionId, event.id, name, format, feeMinor);
        }
        const divisionId = `${event.id}-doubles`;
        const teams = event.country === 'IN'
          ? [`${city.name} A / ${city.name} B`, `${city.name} C / ${city.name} D`]
          : [`${city.name} North / ${city.name} West`, `${city.name} East / ${city.name} South`];
        const matchId = `demo-live-${event.id}`;
        const existingMatch = db.prepare('SELECT tournament_id FROM live_matches WHERE id = ?').get(matchId);
        if (existingMatch && existingMatch.tournament_id !== event.id) throw new Error(`Demo live match ${matchId} is already used by another tournament.`);
        insertLiveMatch.run(matchId, event.id, divisionId, `Court 1 · ${city.name}`, teams[0], teams[1], 8, 6, 'Sets: 1 (11–7)', 'Sets: 0 (7–11)');
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
    }
    console.log(`Demo host: ${email}`);
    if (generatedPassword) console.log(`Generated one-time password: ${generatedPassword}`);
    else if (process.env.DEMO_HOST_PASSWORD) console.log('Host password came from DEMO_HOST_PASSWORD.');
    console.log(`Demo tournaments added: ${created}; total demo tournaments: ${demoEvents.length}.`);
  } finally {
    app.close();
  }
}
