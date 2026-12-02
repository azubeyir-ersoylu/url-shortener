import { Router } from 'express';
import { notFound } from '../utils/errors.js';
import { createLinksRouter } from './links.js';

/** Everything under /api. Unknown /api routes end in a JSON 404. */
export function createApiRouter(deps) {
  const router = Router();
  router.use('/links', createLinksRouter(deps));
  router.use((req, res, next) => {
    next(notFound(`Route ${req.method} ${req.originalUrl} not found`));
  });
  return router;
}
