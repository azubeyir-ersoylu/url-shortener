import { AppError } from './errors.js';

export const MAX_URL_LENGTH = 2048;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

const invalid = (message) => new AppError(400, 'INVALID_URL', message);

/**
 * Validates a user-supplied target URL and returns its normalized form.
 * Throws an AppError (400 INVALID_URL) when the URL is not acceptable.
 *
 * @param {unknown} input  value from the request body
 * @param {string} baseUrl the public base URL of this service
 * @returns {string} normalized URL (URL#href)
 */
export function validateTargetUrl(input, baseUrl) {
  if (input === undefined || input === null || input === '') {
    throw invalid('"url" is required');
  }
  if (typeof input !== 'string') {
    throw invalid('"url" must be a string');
  }

  const raw = input.trim();
  if (raw.length > MAX_URL_LENGTH) {
    throw invalid(`URL must be at most ${MAX_URL_LENGTH} characters`);
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw invalid('URL is not valid');
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw invalid('Only http and https URLs are allowed');
  }
  if (!parsed.hostname) {
    throw invalid('URL must contain a hostname');
  }
  if (parsed.href.length > MAX_URL_LENGTH) {
    throw invalid(`URL must be at most ${MAX_URL_LENGTH} characters`);
  }

  // A short link pointing back at this service would redirect to itself.
  const ownHostname = new URL(baseUrl).hostname.toLowerCase();
  if (parsed.hostname.toLowerCase() === ownHostname) {
    throw invalid('URLs pointing to this service are not allowed');
  }

  return parsed.href;
}
