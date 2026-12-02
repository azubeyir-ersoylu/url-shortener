import { isValidCodeFormat } from '../utils/code.js';
import { notFound } from '../utils/errors.js';

/**
 * GET /:code — redirect to the target URL and count the click.
 *
 * 302 (temporary), not 301: browsers cache 301 redirects permanently, so
 * repeat visits would skip this server and never be counted.
 */
export function createRedirectHandler({ store }) {
  return (req, res, next) => {
    const { code } = req.params;

    // Not something we could have issued: let the 404 handler deal with it.
    if (!isValidCodeFormat(code)) return next();

    // HEAD requests (link checkers, previews) get the redirect without counting.
    const url =
      req.method === 'HEAD' ? store.findByCode(code)?.url : store.recordClick(code);

    if (!url) return next(notFound(`Link "${code}" not found`));

    res.set('Cache-Control', 'no-store');
    res.redirect(302, url);
  };
}
