import { randomInt } from 'node:crypto';

export const ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export const CODE_LENGTH = 7;

/** Letters, digits, "-" and "_", 3–30 characters. Used for aliases and for /:code. */
export const CODE_PATTERN = /^[A-Za-z0-9_-]{3,30}$/;

/** Words that would clash with app routes or look official. Compared case-insensitively. */
export const RESERVED_WORDS = new Set([
  'api',
  'health',
  'index',
  'static',
  'public',
  'admin',
]);

/**
 * Generates a random base62 code using a cryptographically secure RNG.
 * crypto.randomInt avoids the modulo bias of `Math.random()` / `byte % 62`.
 */
export function generateCode(length = CODE_LENGTH) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

export function isValidCodeFormat(value) {
  return typeof value === 'string' && CODE_PATTERN.test(value);
}

export function isReservedWord(value) {
  return RESERVED_WORDS.has(value.toLowerCase());
}
