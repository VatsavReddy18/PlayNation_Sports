export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function sendApiError(res, error) {
  const status = Number.isInteger(error.status) ? error.status : 500;
  const body = { error: { code: error.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'), message: status === 500 ? 'The server could not complete this request.' : error.message } };
  if (error.details) body.error.details = error.details;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
  if (status === 500) console.error(error);
}
