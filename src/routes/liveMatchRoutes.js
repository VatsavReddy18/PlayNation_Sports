import { ApiError } from '../middlewares/errorHandler.js';
import { changeLiveScoreRequest, finalizeLiveMatchRequest, listLiveMatchesRequest, resetLiveScoreRequest } from '../controllers/liveMatchController.js';

export async function handleLiveMatchRoute(req, res, { db, pathname, searchParams, readBody, getUser, getOptionalUser, rateLimit, json }) {
  if (pathname === '/api/v1/live/matches' && req.method === 'GET') {
    const user = await getOptionalUser(req);
    return json(res, 200, listLiveMatchesRequest(db, searchParams.get('country') || 'IN', user));
  }
  const match = pathname.match(/^\/api\/v1\/live\/matches\/([^/]+)(?:\/(score|reset|finalize))?$/);
  if (!match) return false;
  const [, rawId, action] = match;
  const id = decodeURIComponent(rawId);
  if (!action && req.method === 'GET') {
    const user = await getOptionalUser(req);
    const { matches } = listLiveMatchesRequest(db, searchParams.get('country') || 'IN', user);
    const found = matches.find(item => item.id === id);
    if (!found) throw new ApiError(404, 'LIVE_MATCH_NOT_FOUND', 'This live match was not found.');
    return json(res, 200, { match: found });
  }
  rateLimit(`${req.socket.remoteAddress || 'unknown'}:live-score`);
  const user = await getUser(req, res);
  if (!user) return true;
  if (action === 'score' && req.method === 'PATCH') return json(res, 200, changeLiveScoreRequest(db, user, id, await readBody(req)));
  if (action === 'reset' && req.method === 'POST') return json(res, 200, resetLiveScoreRequest(db, user, id, await readBody(req)));
  if (action === 'finalize' && req.method === 'POST') return json(res, 200, finalizeLiveMatchRequest(db, user, id));
  throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed for this live match route.');
}
