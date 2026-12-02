import { DEFAULTS } from './app.js';

/** Loads .env into process.env if the file exists. A missing .env is fine. */
function loadDotEnv() {
  try {
    process.loadEnvFile();
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

function parsePositiveInt(name, value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`Environment variable ${name} must be a positive integer, got "${value}"`);
  }
  return n;
}

/** Reads settings from environment variables (and an optional .env file). */
export function loadConfig(env = process.env) {
  if (env === process.env) loadDotEnv();

  const port = parsePositiveInt('PORT', env.PORT, 3000);
  if (port > 65535) throw new Error(`PORT must be between 1 and 65535, got ${port}`);

  const baseUrl = env.BASE_URL || DEFAULTS.baseUrl;
  try {
    new URL(baseUrl);
  } catch {
    throw new Error(`BASE_URL is not a valid URL: "${baseUrl}"`);
  }

  return {
    port,
    baseUrl,
    dbPath: env.DB_PATH || DEFAULTS.dbPath,
    rateLimitMax: parsePositiveInt('RATE_LIMIT_MAX', env.RATE_LIMIT_MAX, DEFAULTS.rateLimitMax),
  };
}
