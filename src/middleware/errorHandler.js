import { AppError, notFound } from '../utils/errors.js';

/** Runs when no route matched. Passes a 404 to the error handler. */
export function notFoundHandler(req, res, next) {
  next(notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

function notFoundPage(requested) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Link not found</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main class="container not-found">
    <h1>404</h1>
    <p>No short link exists for <code>${escapeHtml(requested)}</code>.</p>
    <p><a href="/">Create a new short link</a></p>
  </main>
</body>
</html>`;
}

/** Browser-facing 404s (anything outside /api) get an HTML page instead of JSON. */
function wantsHtml404(req) {
  return (
    (req.method === 'GET' || req.method === 'HEAD') &&
    !req.path.startsWith('/api/') &&
    req.path !== '/api'
  );
}

/**
 * The single place where errors become HTTP responses.
 * Format: { error: { code, message } }. Unexpected errors are logged on the
 * server and the client only sees a generic message (no stack traces).
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let error = err;

  if (!(error instanceof AppError)) {
    // Errors produced by express.json() (body-parser) carry a "type".
    if (err.type === 'entity.parse.failed') {
      error = new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON');
    } else if (err.type === 'entity.too.large') {
      error = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    } else if (err.type && err.status >= 400 && err.status < 500) {
      error = new AppError(err.status, 'BAD_REQUEST', 'Bad request');
    } else {
      console.error(err);
      error = new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
    }
  }

  if (res.headersSent) return next(err);

  if (error.status === 404 && wantsHtml404(req)) {
    return res.status(404).type('html').send(notFoundPage(req.path.slice(1)));
  }

  res.status(error.status).json({
    error: { code: error.code, message: error.message },
  });
}
