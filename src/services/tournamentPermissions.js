import { tournamentOwner, tournamentStaffRole } from '../models/tournamentModel.js';
import { ApiError } from '../middlewares/errorHandler.js';

export function canManage(user, tournament, staffRole = null) {
  return Boolean(user && tournament && (
    user.role === 'admin' || user.id === tournament.organizerId || staffRole === 'cohost'
  ));
}

export function canScore(user, tournament, staffRole = null) {
  return Boolean(user && tournament && (
    user.role === 'admin' || user.id === tournament.organizerId || staffRole === 'cohost' || staffRole === 'scorekeeper'
  ));
}

function loadTournament(db, user, tournamentId) {
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
  const tournament = tournamentOwner(db, tournamentId);
  if (!tournament) throw new ApiError(404, 'TOURNAMENT_NOT_FOUND', 'Tournament was not found.');
  const staffRole = tournamentStaffRole(db, tournamentId, user.id);
  return { tournament, staffRole };
}

export function requireTournamentManager(db, user, tournamentId) {
  const { tournament, staffRole } = loadTournament(db, user, tournamentId);
  if (!canManage(user, tournament, staffRole)) {
    throw new ApiError(403, 'TOURNAMENT_FORBIDDEN', 'Only the organizer, an assigned cohost, or an admin can manage this tournament.');
  }
  return tournament;
}

export function requireTournamentOwner(db, user, tournamentId) {
  const { tournament } = loadTournament(db, user, tournamentId);
  if (user.role !== 'admin' && tournament.organizerId !== user.id) {
    throw new ApiError(403, 'TOURNAMENT_FORBIDDEN', 'Only the organizer or an admin can do that.');
  }
  return tournament;
}

export function canReadTournament(db, user, tournamentId) {
  const tournament = tournamentOwner(db, tournamentId);
  if (!tournament) return false;
  if (tournament.status === 'published' || user?.role === 'admin' || user?.id === tournament.organizerId) return true;
  return Boolean(user && tournamentStaffRole(db, tournamentId, user.id));
}
