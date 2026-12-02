import { Router } from 'express';
import { isUniqueViolation } from '../db.js';
import { AppError, notFound } from '../utils/errors.js';
import {
  generateCode,
  isReservedWord,
  isValidCodeFormat,
} from '../utils/code.js';
import { validateTargetUrl } from '../utils/url.js';

const MAX_CODE_ATTEMPTS = 5;
const DEFAULT_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 100;

/** Converts a database row into the shape returned by the API. */
function toPublicLink(row, baseUrl) {
  return {
    code: row.code,
    shortUrl: `${baseUrl}/${row.code}`,
    url: row.url,
    clicks: row.clicks,
    createdAt: row.created_at,
    lastClickedAt: row.last_clicked_at,
  };
}

function validateAlias(alias) {
  if (typeof alias !== 'string') {
    throw new AppError(400, 'INVALID_ALIAS', '"alias" must be a string');
  }
  if (!isValidCodeFormat(alias)) {
    throw new AppError(
      400,
      'INVALID_ALIAS',
      'Alias must be 3â€“30 characters: letters, digits, "-" or "_"',
    );
  }
  if (isReservedWord(alias)) {
    throw new AppError(400, 'ALIAS_RESERVED', `"${alias}" is a reserved word`);
  }
  return alias;
}

/** Parses a positive integer query parameter; returns null when invalid. */
function parsePositiveInt(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 ? n : null;
}

/**
 * Router for /api/links.
 * @param {{ store: ReturnType<import('../db.js').openDatabase>, baseUrl: string, createLimiter: import('express').RequestHandler, codeGenerator?: () => string }} deps
 */
export function createLinksRouter({ store, baseUrl, createLimiter, codeGenerator = generateCode }) {
  const router = Router();

  // Create a short link. Rate limiting applies to this route only.
  router.post('/', createLimiter, (req, res) => {
    const body = req.body;
    if (body === undefined || body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new AppError(
        400,
        'INVALID_BODY',
        'Request body must be a JSON object (Content-Type: application/json)',
      );
    }

    const url = validateTargetUrl(body.url, baseUrl);
    const hasAlias = body.alias !== undefined && body.alias !== null && body.alias !== '';

    let row;
    if (hasAlias) {
      const alias = validateAlias(body.alias);
      try {
        row = store.insert(alias, url);
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new AppError(409, 'ALIAS_TAKEN', `Alias "${alias}" is already taken`);
        }
        throw err;
      }
    } else {
      // Random codes rarely collide (62^7 â‰ˆ 3.5 trillion), but if they do the
      // UNIQUE constraint rejects the insert and we simply try a new code.
      for (let attempt = 1; !row; attempt++) {
        try {
          row = store.insert(codeGenerator(), url);
        } catch (err) {
          if (!isUniqueViolation(err) || attempt >= MAX_CODE_ATTEMPTS) throw err;
        }
      }
    }

    const { lastClickedAt, ...created } = toPublicLink(row, baseUrl);
    res.status(201).location(created.shortUrl).json(created);
  });

  // List links, newest first.
  router.get('/', (req, res) => {
    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_PAGE_LIMIT);
    if (page === null || limit === null || limit > MAX_PAGE_LIMIT) {
      throw new AppError(
        400,
        'INVALID_PAGINATION',
        `"page" must be an integer â‰¥ 1 and "limit" an integer between 1 and ${MAX_PAGE_LIMIT}`,
      );
    }

    const items = store
      .list(limit, (page - 1) * limit)
      .map((row) => toPublicLink(row, baseUrl));
    res.json({ items, page, limit, total: store.count() });
  });

  // Stats for one link.
  router.get('/:code', (req, res) => {
    const row = store.findByCode(req.params.code);
    if (!row) throw notFound(`Link "${req.params.code}" not found`);
    res.json(toPublicLink(row, baseUrl));
  });

  router.delete('/:code', (req, res) => {
    if (!store.remove(req.params.code)) {
      throw notFound(`Link "${req.params.code}" not found`);
    }
    res.status(204).end();
  });

  return router;
}
