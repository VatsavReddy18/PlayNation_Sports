import { ApiError } from '../middlewares/errorHandler.js';
import {
  cancelTournamentSchema, createDivisionSchema, createTournamentSchema, emptyBodySchema, parseTournamentSearch,
  staffListSchema, tournamentRulesSchema, updateTournamentSchema
} from '../validators/tournamentValidator.js';
import {
  cancelTournament, createDivision, createTournament, editTournament,
  editTournamentRules, publishTournament, readTournament, readTournamentDivisions,
  replaceStaff, searchTournaments
} from '../services/tournamentService.js';
import {
  divisionsView, staffView, tournamentCreatedView, tournamentListView,
  tournamentCancelledView, tournamentPublishedView, tournamentUpdatedView, tournamentView
} from '../views/tournamentView.js';

function validate(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message }));
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please check the submitted fields.', details);
  }
  return result.data;
}

function validateSearch(searchParams) {
  const result = parseTournamentSearch(searchParams);
  if (!result.success) {
    const details = result.error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message }));
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please check the search filters.', details);
  }
  return result.data;
}

export function createTournamentRequest(db, user, body) {
  return tournamentCreatedView(createTournament(db, user, validate(createTournamentSchema, body)));
}

export function listTournamentRequest(db, query) {
  return tournamentListView(searchTournaments(db, validateSearch(query)));
}

export function getTournamentRequest(db, id, user) {
  return { tournament: tournamentView(readTournament(db, id, user)) };
}

export function updateTournamentRequest(db, user, id, body) {
  const input = validate(updateTournamentSchema, body);
  if (!Object.keys(input).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Provide at least one tournament field to update.');
  return tournamentUpdatedView(editTournament(db, user, id, input));
}

export function publishTournamentRequest(db, user, id, body) {
  validate(emptyBodySchema, body);
  return tournamentPublishedView(publishTournament(db, user, id));
}

export function cancelTournamentRequest(db, user, id, body) {
  return tournamentCancelledView(cancelTournament(db, user, id, validate(cancelTournamentSchema, body).reason));
}

export function replaceTournamentStaffRequest(db, user, id, body) {
  return staffView(replaceStaff(db, user, id, validate(staffListSchema, body)));
}

export function updateTournamentRulesRequest(db, user, id, body) {
  return tournamentUpdatedView(editTournamentRules(db, user, id, validate(tournamentRulesSchema, body)));
}

export function createDivisionRequest(db, user, id, body) {
  return divisionsView([createDivision(db, user, id, validate(createDivisionSchema, body))]);
}

export function listTournamentDivisionsRequest(db, id, user) {
  return divisionsView(readTournamentDivisions(db, id, user));
}
