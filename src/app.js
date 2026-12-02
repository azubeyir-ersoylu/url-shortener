import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { openDatabase } from './db.js';
import { createApiRouter } from './routes/api.js';
import { createRedirectHandler } from './routes/redirect.js';
import { createLinkRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));

export const DEFAULTS = Object.freeze({
  dbPath: './data/links.db',
  baseUrl: 'http://localhost:3000',
  rateLimitMax: 50,
  rateLimitWindowMs: 15 * 60 * 1000,
});

/**
 * Builds the Express application. Does not start a server, so tests can pass
 * their own settings (e.g. dbPath ":memory:" and a high rate limit).
 *
 * @param {object} [options]
 * @param {string} [options.dbPath]            SQLite file path or ":memory:"
 * @param {string} [options.baseUrl]           public base URL used in shortUrl
 * @param {number} [options.rateLimitMax]      max POST /api/links per window
 * @param {number} [options.rateLimitWindowMs] rate-limit window length
 * @param {() => string} [options.codeGenerator] override random code generation (tests)
 * @returns {import('express').Express} app; the link store is at app.locals.store
 */
export function createApp(options = {}) {
  const config = { ...DEFAULTS, ...options };
  const baseUrl = config.baseUrl.replace(/\/+$/, '');
  const store = openDatabase(config.dbPath);
  const createLimiter = createLinkRateLimiter({
    max: config.rateLimitMax,
    windowMs: config.rateLimitWindowMs,
  });

  const app = express();
  app.disable('x-powered-by');
  app.locals.store = store;

  // The order matters: each request walks down this list until something answers.
  app.use(helmet());
  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(path.resolve(PUBLIC_DIR)));
  app.use(
    '/api',
    createApiRouter({ store, baseUrl, createLimiter, codeGenerator: config.codeGenerator }),
  );
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/:code', createRedirectHandler({ store }));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
