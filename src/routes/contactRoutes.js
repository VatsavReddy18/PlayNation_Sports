import { listContactRequests, submitContact, updateContactRequest } from '../controllers/contactController.js';
import { ApiError } from '../middlewares/errorHandler.js';

export async function handleContactRoute(req, res, { db, pathname, searchParams, readBody, getUser, rateLimit, json }) {
  if (req.method === 'POST' && pathname === '/api/v1/contact') {
    rateLimit(req.socket.remoteAddress || 'unknown');
    json(res, 201, submitContact(db, await readBody(req)));
    return true;
  }
  if (req.method === 'GET' && pathname === '/api/v1/contact') {
    const user = await getUser(req, res);
    if (!user) return true;
    json(res, 200, listContactRequests(db, user, searchParams));
    return true;
  }
  const match = pathname.match(/^\/api\/v1\/contact\/([\w-]+)$/);
  if (req.method === 'PATCH' && match) {
    const user = await getUser(req, res);
    if (!user) return true;
    json(res, 200, updateContactRequest(db, user, match[1], await readBody(req)));
    return true;
  }
  if (pathname.startsWith('/api/v1/contact')) throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
  return false;
}
