import { rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/errors.js';

/**
 * Limits how many links one client (IP) can create per time window.
 * Each call creates an independent in-memory counter, so every app instance
 * (and every test) starts from zero.
 */
export function createLinkRateLimiter({ max, windowMs }) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => {
      next(
        new AppError(429, 'RATE_LIMITED', 'Too many links created, please try again later'),
      );
    },
  });
}
