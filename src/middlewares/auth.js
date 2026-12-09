import { ApiError } from './errorHandler.js';

export function requireRole(user, allowedRoles) {
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
  if (!allowedRoles.includes(user.role)) throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to do that.');
  return user;
}
