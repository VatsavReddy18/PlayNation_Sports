import { ApiError } from '../middlewares/errorHandler.js';
import {
  cancelTournamentRequest, createDivisionRequest, createTournamentRequest,
  getTournamentRequest, listTournamentDivisionsRequest, listTournamentRequest,
  publishTournamentRequest, replaceTournamentStaffRequest, updateTournamentRequest,
  updateTournamentRulesRequest
} from '../controllers/tournamentController.js';

export async function handleTournamentRoute(req, res, {
  db, pathname, searchParams, readBody, getUser, getOptionalUser, rateLimit, json
}) {
  const collectionPath = pathname === '/api/v1/tournaments';
  const divisionsMatch = pathname.match(/^\/api\/v1\/tournaments\/([^/]+)\/divisions$/);
  const actionMatch = pathname.match(/^\/api\/v1\/tournaments\/([^/]+)\/(publish|cancel|staff|rules|divisions)$/);
  const tournamentMatch = pathname.match(/^\/api\/v1\/tournaments\/([^/]+)$/);
  const matchesScope = collectionPath || tournamentMatch || actionMatch || divisionsMatch;
  if (!matchesScope) return false;

  const limit = () => rateLimit(`${req.socket.remoteAddress || 'unknown'}:tournaments`);
  const requireUser = async () => getUser(req, res);
  const optionalUser = async () => getOptionalUser(req);

  if (collectionPath && req.method === 'GET') return json(res, 200, listTournamentRequest(db, searchParams));
  if (collectionPath && req.method === 'POST') {
    limit();
    const user = await requireUser();
    if (!user) return true;
    return json(res, 201, createTournamentRequest(db, user, await readBody(req)));
  }
  if (tournamentMatch && req.method === 'GET') {
    const user = await optionalUser();
    return json(res, 200, getTournamentRequest(db, decodeURIComponent(tournamentMatch[1]), user));
  }
  if (tournamentMatch && req.method === 'PATCH') {
    limit();
    const user = await requireUser();
    if (!user) return true;
    return json(res, 200, updateTournamentRequest(db, user, decodeURIComponent(tournamentMatch[1]), await readBody(req)));
  }

  if (actionMatch) {
    const [, rawId, action] = actionMatch;
    const id = decodeURIComponent(rawId);
    if (action === 'publish' && req.method === 'POST') {
      limit();
      const user = await requireUser();
      if (!user) return true;
      return json(res, 200, publishTournamentRequest(db, user, id, await readBody(req)));
    }
    if (action === 'cancel' && req.method === 'POST') {
      limit();
      const user = await requireUser();
      if (!user) return true;
      return json(res, 200, cancelTournamentRequest(db, user, id, await readBody(req)));
    }
    if (action === 'staff' && req.method === 'PUT') {
      limit();
      const user = await requireUser();
      if (!user) return true;
      return json(res, 200, replaceTournamentStaffRequest(db, user, id, await readBody(req)));
    }
    if (action === 'rules' && req.method === 'PUT') {
      limit();
      const user = await requireUser();
      if (!user) return true;
      return json(res, 200, updateTournamentRulesRequest(db, user, id, await readBody(req)));
    }
    if (action === 'divisions' && req.method === 'POST') {
      limit();
      const user = await requireUser();
      if (!user) return true;
      return json(res, 201, createDivisionRequest(db, user, id, await readBody(req)));
    }
  }
  if (divisionsMatch && req.method === 'GET') {
    const user = await optionalUser();
    return json(res, 200, listTournamentDivisionsRequest(db, decodeURIComponent(divisionsMatch[1]), user));
  }

  throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed for this tournament route.');
}
