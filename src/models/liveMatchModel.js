import { tournamentOwner, tournamentStaffRole } from './tournamentModel.js';
import { canScore } from '../services/tournamentPermissions.js';

const liveMatchSelect = `m.id, m.tournament_id AS tournamentId, m.division_id AS divisionId,
  m.court_label AS court, t.name AS event, COALESCE(d.name, '') AS division,
  m.team_a AS teamA, m.team_b AS teamB, m.score_a AS scoreA, m.score_b AS scoreB,
  m.sets_a AS setsA, m.sets_b AS setsB, m.game_label AS gameLabel, m.status,
  m.version, m.updated_at AS updatedAt, t.country, t.city`;

export function listLiveMatches(db, country, user) {
  const matches = db.prepare(`SELECT ${liveMatchSelect}, t.organizer_id AS organizerId
    FROM live_matches m JOIN tournaments t ON t.id = m.tournament_id
    LEFT JOIN divisions d ON d.id = m.division_id
    WHERE t.status = 'published' AND t.country = ?
    ORDER BY m.updated_at DESC, m.id`).all(country);
  return matches.map(({ organizerId, ...match }) => {
    const staffRole = user ? tournamentStaffRole(db, match.tournamentId, user.id) : null;
    return { ...match, canEdit: canScore(user, { organizerId }, staffRole) };
  });
}

export function getLiveMatch(db, id) {
  return db.prepare(`SELECT ${liveMatchSelect}, t.organizer_id AS organizerId, t.status AS tournamentStatus
    FROM live_matches m JOIN tournaments t ON t.id = m.tournament_id
    LEFT JOIN divisions d ON d.id = m.division_id WHERE m.id = ?`).get(id) || null;
}

export function updateLiveMatchScore(db, user, id, { side, delta }) {
  const match = getLiveMatch(db, id);
  if (!match || match.tournamentStatus !== 'published') return null;
  const tournament = tournamentOwner(db, match.tournamentId);
  const staffRole = tournamentStaffRole(db, match.tournamentId, user.id);
  if (!canScore(user, tournament, staffRole)) return { forbidden: true };
  if (match.status === 'FINAL') return { final: true };
  const column = side === 'a' ? 'score_a' : 'score_b';
  const current = side === 'a' ? match.scoreA : match.scoreB;
  const next = Math.max(0, current + delta);
  db.prepare(`UPDATE live_matches SET ${column} = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?`)
    .run(next, id);
  return getLiveMatch(db, id);
}

export function resetLiveMatchSide(db, user, id, side) {
  const match = getLiveMatch(db, id);
  if (!match || match.tournamentStatus !== 'published') return null;
  const tournament = tournamentOwner(db, match.tournamentId);
  const staffRole = tournamentStaffRole(db, match.tournamentId, user.id);
  if (!canScore(user, tournament, staffRole)) return { forbidden: true };
  if (match.status === 'FINAL') return { final: true };
  const column = side === 'a' ? 'score_a' : 'score_b';
  db.prepare(`UPDATE live_matches SET ${column} = 0, version = version + 1, updated_at = datetime('now') WHERE id = ?`).run(id);
  return getLiveMatch(db, id);
}

export function finalizeLiveMatch(db, user, id) {
  const match = getLiveMatch(db, id);
  if (!match || match.tournamentStatus !== 'published') return null;
  const tournament = tournamentOwner(db, match.tournamentId);
  const staffRole = tournamentStaffRole(db, match.tournamentId, user.id);
  if (!canScore(user, tournament, staffRole)) return { forbidden: true };
  db.prepare("UPDATE live_matches SET status = 'FINAL', version = version + 1, updated_at = datetime('now') WHERE id = ?").run(id);
  return getLiveMatch(db, id);
}
