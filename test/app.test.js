import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp } from './helpers.js';

describe('health and general routes', () => {
  it('GET /health returns { status: "ok" }', async () => {
    const { api } = makeApp();
    const res = await api.get('/health').expect(200);
    assert.deepEqual(res.body, { status: 'ok' });
  });

  it('serves the web UI at /', async () => {
    const { api } = makeApp();
    const res = await api.get('/').expect(200);
    assert.match(res.headers['content-type'], /html/);
    assert.match(res.text, /<script src="\/app\.js"/);
  });

  it('sets security headers via helmet', async () => {
    const { api } = makeApp();
    const res = await api.get('/health').expect(200);
    assert.ok(res.headers['content-security-policy']);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('returns 404 JSON for unknown /api routes', async () => {
    const { api } = makeApp();
    for (const [method, path] of [
      ['get', '/api'],
      ['get', '/api/unknown'],
      ['post', '/api/nothing'],
      ['put', '/api/links/abc'],
    ]) {
      const res = await api[method](path).expect(404);
      assert.match(res.headers['content-type'], /json/, `${method} ${path}`);
      assert.equal(res.body.error.code, 'NOT_FOUND', `${method} ${path}`);
    }
  });

  it('never exposes stack traces for unexpected errors', async () => {
    const { app, api } = makeApp();
    app.locals.store.close(); // make every query fail
    const originalError = console.error;
    console.error = () => {};
    try {
      const res = await api.get('/api/links').expect(500);
      assert.deepEqual(res.body, {
        error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
      });
      assert.doesNotMatch(res.text, /at .*\.js/);
    } finally {
      console.error = originalError;
    }
  });
});

describe('rate limiting', () => {
  it('returns 429 RATE_LIMITED after RATE_LIMIT_MAX link creations', async () => {
    const { api } = makeApp({ rateLimitMax: 3 });
    for (let i = 0; i < 3; i++) {
      await api.post('/api/links').send({ url: 'https://example.com' }).expect(201);
    }
    const res = await api.post('/api/links').send({ url: 'https://example.com' }).expect(429);
    assert.equal(res.body.error.code, 'RATE_LIMITED');
  });

  it('only limits POST /api/links, not reads or redirects', async () => {
    const { api } = makeApp({ rateLimitMax: 1 });
    const created = await api.post('/api/links').send({ url: 'https://example.com' }).expect(201);
    await api.post('/api/links').send({ url: 'https://example.com' }).expect(429);

    for (let i = 0; i < 5; i++) {
      await api.get('/api/links').expect(200);
      await api.get(`/${created.body.code}`).expect(302);
    }
  });
});
