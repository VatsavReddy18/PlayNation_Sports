const tournamentColumns = `id, organizer_id AS organizerId, name, description, sport, event_type AS eventType,
  status, country, state, city, currency, timezone, venue_name AS venueName, venue_address AS venueAddress,
  venue_postal_code AS venuePostalCode, venue_lat AS venueLat, venue_lng AS venueLng,
  start_at AS startAt, end_at AS endAt, registration_opens_at AS registrationOpensAt,
  registration_closes_at AS registrationClosesAt, custom_rules AS customRules,
  cancelled_reason AS cancelledReason, published_at AS publishedAt, created_at AS createdAt, updated_at AS updatedAt`;

const divisionColumns = `d.id, d.tournament_id AS tournamentId, d.name, d.format, d.skill_level AS skillLevel,
  d.min_age AS minAge, d.fee_minor AS feeMinor, d.max_teams AS maxTeams, d.registered_count AS registeredCount,
  d.scoring_rules AS scoringRules, d.created_at AS createdAt, t.currency`;

function parseScoringRules(division) {
  return { ...division, scoringRules: JSON.parse(division.scoringRules) };
}

export function initializeTournamentSearch(db) {
  try {
    db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS tournament_fts USING fts5(name, description, content='tournaments', content_rowid='rowid');
      CREATE TRIGGER IF NOT EXISTS tournaments_fts_insert AFTER INSERT ON tournaments BEGIN
        INSERT INTO tournament_fts(rowid, name, description) VALUES (new.rowid, new.name, new.description);
      END;
      CREATE TRIGGER IF NOT EXISTS tournaments_fts_delete AFTER DELETE ON tournaments BEGIN
        INSERT INTO tournament_fts(tournament_fts, rowid, name, description) VALUES ('delete', old.rowid, old.name, old.description);
      END;
      CREATE TRIGGER IF NOT EXISTS tournaments_fts_update AFTER UPDATE OF name, description ON tournaments BEGIN
        INSERT INTO tournament_fts(tournament_fts, rowid, name, description) VALUES ('delete', old.rowid, old.name, old.description);
        INSERT INTO tournament_fts(rowid, name, description) VALUES (new.rowid, new.name, new.description);
      END;
      INSERT INTO tournament_fts(tournament_fts) VALUES ('rebuild');`);
    return true;
  } catch {
    return false;
  }
}

function tournamentHasFts(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'tournament_fts'").get());
}

export function insertTournament(db, tournament) {
  db.prepare(`INSERT INTO tournaments
    (id, organizer_id, name, description, sport, event_type, country, state, city, currency, timezone,
     venue_name, venue_address, venue_postal_code, venue_lat, venue_lng, start_at, end_at,
     registration_opens_at, registration_closes_at, custom_rules)
    VALUES (@id, @organizerId, @name, @description, @sport, @eventType, @country, @state, @city, @currency, @timezone,
     @venueName, @venueAddress, @venuePostalCode, @venueLat, @venueLng, @startAt, @endAt,
     @registrationOpensAt, @registrationClosesAt, @customRules)`).run(tournament);
  return getTournament(db, tournament.id);
}

export function getTournament(db, id) {
  const tournament = db.prepare(`SELECT ${tournamentColumns} FROM tournaments WHERE id = ?`).get(id);
  if (!tournament) return null;
  tournament.divisions = db.prepare(`SELECT ${divisionColumns} FROM divisions d JOIN tournaments t ON t.id = d.tournament_id WHERE d.tournament_id = ? ORDER BY d.name COLLATE NOCASE, d.id`).all(id).map(parseScoringRules);
  return tournament;
}

export function updateTournament(db, id, values) {
  const fields = {
    name: 'name', description: 'description', sport: 'sport', eventType: 'event_type', country: 'country',
    state: 'state', city: 'city', currency: 'currency', timezone: 'timezone',
    venueName: 'venue_name', venueAddress: 'venue_address', venuePostalCode: 'venue_postal_code',
    venueLat: 'venue_lat', venueLng: 'venue_lng', startAt: 'start_at', endAt: 'end_at',
    registrationOpensAt: 'registration_opens_at', registrationClosesAt: 'registration_closes_at',
    customRules: 'custom_rules'
  };
  const keys = Object.keys(values).filter(key => fields[key]);
  if (keys.length) {
    const assignments = keys.map(key => `${fields[key]} = @${key}`).join(', ');
    const bound = Object.fromEntries(keys.map(key => [key, values[key]]));
    db.prepare(`UPDATE tournaments SET ${assignments}, updated_at = datetime('now') WHERE id = @id`).run({ id, ...bound });
  }
  return getTournament(db, id);
}

export function deleteTournament(db, id) {
  return db.prepare("DELETE FROM tournaments WHERE id = ? AND status = 'draft'").run(id).changes > 0;
}

export function setTournamentStatus(db, id, status, cancelledReason = null) {
  const publishedAt = status === 'published' ? new Date().toISOString() : null;
  db.prepare(`UPDATE tournaments SET status = ?, published_at = COALESCE(?, published_at), cancelled_reason = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(status, publishedAt, status === 'cancelled' ? cancelledReason : null, id);
  return getTournament(db, id);
}

export function listPublishedTournaments(db, filters) {
  const clauses = ["t.status = 'published'"];
  const values = {};
  for (const key of ['country', 'state', 'city', 'sport']) {
    if (filters[key]) { clauses.push(`t.${key} = @${key}`); values[key] = filters[key]; }
  }
  if (filters.startsAfter) { clauses.push('t.start_at >= @startsAfter'); values.startsAfter = filters.startsAfter; }
  if (filters.startsBefore) { clauses.push('t.start_at <= @startsBefore'); values.startsBefore = filters.startsBefore; }
  if (filters.query) {
    if (tournamentHasFts(db)) {
      const terms = filters.query.match(/[\p{L}\p{N}]+/gu) || [];
      if (terms.length) {
        clauses.push('t.rowid IN (SELECT rowid FROM tournament_fts WHERE tournament_fts MATCH @query)');
        values.query = terms.map(term => `"${term.replaceAll('"', '""')}"`).join(' AND ');
      }
    } else {
      clauses.push("(t.name LIKE @query ESCAPE '\\' OR t.description LIKE @query ESCAPE '\\')");
      values.query = `%${filters.query.replace(/[\\%_]/g, '\\$&')}%`;
    }
  }
  const rows = db.prepare(`SELECT ${tournamentColumns.split(', ').map(column => `t.${column}`).join(', ')}
    FROM tournaments t WHERE ${clauses.join(' AND ')} ORDER BY t.start_at, t.id`).all(values);
  return rows.map(row => ({ ...row, divisions: db.prepare(`SELECT ${divisionColumns} FROM divisions d JOIN tournaments t ON t.id = d.tournament_id WHERE d.tournament_id = ? ORDER BY d.name COLLATE NOCASE, d.id`).all(row.id).map(parseScoringRules) }));
}

export function insertDivision(db, division) {
  db.prepare(`INSERT INTO divisions (id, tournament_id, name, format, skill_level, min_age, fee_minor, max_teams, scoring_rules)
    VALUES (@id, @tournamentId, @name, @format, @skillLevel, @minAge, @feeMinor, @maxTeams, @scoringRules)`).run({
    ...division, scoringRules: JSON.stringify(division.scoringRules)
  });
  return getDivision(db, division.id);
}

export function getDivision(db, id) {
  const division = db.prepare(`SELECT ${divisionColumns} FROM divisions d JOIN tournaments t ON t.id = d.tournament_id WHERE d.id = ?`).get(id);
  return division ? parseScoringRules(division) : null;
}

export function updateDivision(db, id, values) {
  const fields = { name: 'name', format: 'format', skillLevel: 'skill_level', minAge: 'min_age', feeMinor: 'fee_minor', maxTeams: 'max_teams', scoringRules: 'scoring_rules' };
  const keys = Object.keys(values).filter(key => fields[key]);
  if (keys.length) {
    const assignments = keys.map(key => `${fields[key]} = @${key}`).join(', ');
    const update = { id, ...values };
    if (Object.hasOwn(update, 'scoringRules')) update.scoringRules = JSON.stringify(update.scoringRules);
    db.prepare(`UPDATE divisions SET ${assignments} WHERE id = @id`).run(update);
  }
  return getDivision(db, id);
}

export function deleteDivision(db, id) {
  return db.prepare('DELETE FROM divisions WHERE id = ?').run(id).changes > 0;
}

export function replaceTournamentStaff(db, tournamentId, staff) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM tournament_staff WHERE tournament_id = ?').run(tournamentId);
    const add = db.prepare('INSERT INTO tournament_staff (tournament_id, user_id, role) VALUES (?, ?, ?)');
    for (const member of staff) add.run(tournamentId, member.userId, member.role);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return listTournamentStaff(db, tournamentId);
}

export function listTournamentStaff(db, tournamentId) {
  return db.prepare(`SELECT ts.tournament_id AS tournamentId, ts.user_id AS userId, ts.role, ts.created_at AS createdAt,
    u.full_name AS name, u.email FROM tournament_staff ts JOIN users u ON u.id = ts.user_id
    WHERE ts.tournament_id = ? ORDER BY ts.created_at, ts.user_id`).all(tournamentId);
}

export function tournamentOwner(db, tournamentId) {
  return db.prepare('SELECT organizer_id AS organizerId, status FROM tournaments WHERE id = ?').get(tournamentId) || null;
}

export function tournamentStaffRole(db, tournamentId, userId) {
  return db.prepare('SELECT role FROM tournament_staff WHERE tournament_id = ? AND user_id = ?').get(tournamentId, userId)?.role || null;
}

export function tournamentUsersExist(db, emails) {
  if (!emails.length) return [];
  const placeholders = emails.map(() => '?').join(',');
  return db.prepare(`SELECT id, email FROM users WHERE lower(email) IN (${placeholders})`).all(...emails.map(email => email.toLowerCase()));
}

export function tournamentDivision(db, divisionId) {
  return db.prepare('SELECT id, tournament_id AS tournamentId FROM divisions WHERE id = ?').get(divisionId) || null;
}

export function tournamentDistanceKm(from, to) {
  const radians = degrees => degrees * Math.PI / 180;
  const latitudeDelta = radians(to.venueLat - from.latitude);
  const longitudeDelta = radians(to.venueLng - from.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.venueLat)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}
