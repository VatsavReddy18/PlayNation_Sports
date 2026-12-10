import { ApiError } from '../middlewares/errorHandler.js';
import { finalizeLiveMatch, getLiveMatch, listLiveMatches, resetLiveMatchSide, updateLiveMatchScore } from '../models/liveMatchModel.js';
import { scoreChangeSchema, scoreResetSchema } from '../validators/liveMatchValidator.js';

export function listLiveMatchesRequest(db, country, user) {
  if (!['IN', 'US'].includes(country)) throw new ApiError(400, 'INVALID_COUNTRY', 'Choose India or United States.');
  return { matches: listLiveMatches(db, country, user) };
}

function resultOrError(result, id) {
  if (!result) throw new ApiError(404, 'LIVE_MATCH_NOT_FOUND', 'This live match was not found.');
  if (result.forbidden) throw new ApiError(403, 'LIVE_SCORE_FORBIDDEN', 'Only the tournament host, an assigned scorekeeper, or an admin can change this score.');
  if (result.final) throw new ApiError(409, 'LIVE_MATCH_FINAL', 'This match is final and can no longer be edited.');
  return { match: result };
}

export function changeLiveScoreRequest(db, user, id, body) {
  const parsed = scoreChangeSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_SCORE_CHANGE', 'Choose a team and increase or decrease its score by one.');
  return resultOrError(updateLiveMatchScore(db, user, id, parsed.data), id);
}

export function resetLiveScoreRequest(db, user, id, body) {
  const parsed = scoreResetSchema.safeParse(body);
  if (!parsed.success) throw new ApiError(400, 'INVALID_SCORE_RESET', 'Choose the team whose score should be reset.');
  return resultOrError(resetLiveMatchSide(db, user, id, parsed.data.side), id);
}

export function finalizeLiveMatchRequest(db, user, id) {
  return resultOrError(finalizeLiveMatch(db, user, id), id);
}
