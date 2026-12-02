import { after } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

export const BASE_URL = 'http://sho.rt';

/**
 * Creates a fresh app backed by an in-memory SQLite database.
 * Nothing is written to disk and each call is fully isolated.
 * Rate limiting is set very high unless a test overrides it.
 */
export function makeApp(options = {}) {
  const app = createApp({
    dbPath: ':memory:',
    baseUrl: BASE_URL,
    rateLimitMax: 10_000,
    ...options,
  });
  after(() => app.locals.store.close());
  return { app, api: request(app) };
}

/** Creates a link and returns the response body. */
export async function createLink(api, body) {
  const res = await api.post('/api/links').send(body).expect(201);
  return res.body;
}
