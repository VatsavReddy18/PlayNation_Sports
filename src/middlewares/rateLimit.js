import { ApiError } from './errorHandler.js';

export function createContactRateLimiter({ limit = 5, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
  const requests = new Map();
  let checks = 0;
  return ip => {
    const time = now();
    checks += 1;
    if (checks % 1000 === 0) {
      for (const [address, timestamps] of requests) {
        const recent = timestamps.filter(timestamp => timestamp > time - windowMs);
        if (recent.length) requests.set(address, recent);
        else requests.delete(address);
      }
    }
    const active = (requests.get(ip) || []).filter(timestamp => timestamp > time - windowMs);
    if (active.length >= limit) throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please try again later.');
    active.push(time);
    requests.set(ip, active);
  };
}
