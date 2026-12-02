import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_URL, createLink, makeApp } from './helpers.js';

describe('POST /api/links', () => {
  it('creates a short link with a random 7-character code', async () => {
    const { api } = makeApp();
    const res = await api
      .post('/api/links')
      .send({ url: 'https://example.com/some/long/path?x=1' })
      .expect('Content-Type', /json/)
      .expect(201);

    assert.match(res.body.code, /^[0-9A-Za-z]{7}$/);
    assert.equal(res.body.shortUrl, `${BASE_URL}/${res.body.code}`);
    assert.equal(res.body.url, 'https://example.com/some/long/path?x=1');
    assert.equal(res.body.clicks, 0);
    assert.ok(!Number.isNaN(Date.parse(res.body.createdAt)));
    assert.match(res.body.createdAt, /Z$/, 'createdAt should be ISO 8601 UTC');
  });

  it('creates a new code when the same URL is submitted again', async () => {
    const { api } = makeApp();
    const a = await createLink(api, { url: 'https://example.com' });
    const b = await createLink(api, { url: 'https://example.com' });
    assert.notEqual(a.code, b.code);
  });

  it('retries with a new code when a generated code already exists', async () => {
    const codes = ['SAME123', 'SAME123', 'SAME123', 'OTHER45'];
    const { api } = makeApp({ codeGenerator: () => codes.shift() });
    const first = await createLink(api, { url: 'https://example.com/1' });
    const second = await createLink(api, { url: 'https://example.com/2' });
    assert.equal(first.code, 'SAME123');
    assert.equal(second.code, 'OTHER45');
  });

  it('gives up with 500 after too many code collisions', async () => {
    const { api } = makeApp({ codeGenerator: () => 'ALWAYS1' });
    await createLink(api, { url: 'https://example.com/1' });
    const originalError = console.error;
    console.error = () => {};
    try {
      const res = await api.post('/api/links').send({ url: 'https://example.com/2' }).expect(500);
      assert.equal(res.body.error.code, 'INTERNAL_ERROR');
    } finally {
      console.error = originalError;
    }
  });

  it('accepts a custom alias', async () => {
    const { api } = makeApp();
    const link = await createLink(api, { url: 'https://example.com', alias: 'My_link-1' });
    assert.equal(link.code, 'My_link-1');
    assert.equal(link.shortUrl, `${BASE_URL}/My_link-1`);
  });

  it('treats aliases as case-sensitive', async () => {
    const { api } = makeApp();
    await createLink(api, { url: 'https://example.com/a', alias: 'docs' });
    const upper = await createLink(api, { url: 'https://example.com/b', alias: 'Docs' });
    assert.equal(upper.code, 'Docs');
  });

  it('returns 409 ALIAS_TAKEN when the alias already exists', async () => {
    const { api } = makeApp();
    await createLink(api, { url: 'https://example.com', alias: 'taken' });
    const res = await api
      .post('/api/links')
      .send({ url: 'https://example.org', alias: 'taken' })
      .expect(409);
    assert.equal(res.body.error.code, 'ALIAS_TAKEN');
  });

  it('rejects reserved aliases (case-insensitively)', async () => {
    const { api } = makeApp();
    for (const alias of ['api', 'health', 'index', 'static', 'public', 'admin', 'ADMIN']) {
      const res = await api
        .post('/api/links')
        .send({ url: 'https://example.com', alias })
        .expect(400);
      assert.equal(res.body.error.code, 'ALIAS_RESERVED', alias);
    }
  });

  it('rejects aliases with a bad format or length', async () => {
    const { api } = makeApp();
    for (const alias of ['ab', 'a'.repeat(31), 'has space', 'dot.ted', 'slash/x', 'ünï']) {
      const res = await api
        .post('/api/links')
        .send({ url: 'https://example.com', alias })
        .expect(400);
      assert.equal(res.body.error.code, 'INVALID_ALIAS', alias);
    }
  });

  it('rejects an alias of the wrong type', async () => {
    const { api } = makeApp();
    const res = await api
      .post('/api/links')
      .send({ url: 'https://example.com', alias: 12345 })
      .expect(400);
    assert.equal(res.body.error.code, 'INVALID_ALIAS');
  });
});

describe('POST /api/links – URL validation', () => {
  const cases = [
    ['javascript: URLs', 'javascript:alert(1)'],
    ['data: URLs', 'data:text/html,<script>alert(1)</script>'],
    ['file: URLs', 'file:///etc/passwd'],
    ['ftp: URLs', 'ftp://example.com/file.txt'],
    ['URLs without a hostname', 'https://'],
    ['strings that are not URLs', 'not a url'],
    ['relative URLs', '/just/a/path'],
    ['URLs longer than 2048 characters', `https://example.com/${'a'.repeat(2048)}`],
    ['URLs pointing to this service', `${BASE_URL}/abc1234`],
  ];

  for (const [name, url] of cases) {
    it(`rejects ${name}`, async () => {
      const { api } = makeApp();
      const res = await api.post('/api/links').send({ url }).expect(400);
      assert.equal(res.body.error.code, 'INVALID_URL');
      assert.equal(typeof res.body.error.message, 'string');
    });
  }

  it('rejects a missing url field', async () => {
    const { api } = makeApp();
    const res = await api.post('/api/links').send({}).expect(400);
    assert.equal(res.body.error.code, 'INVALID_URL');
  });

  it('rejects a url of the wrong type', async () => {
    const { api } = makeApp();
    const res = await api.post('/api/links').send({ url: ['https://example.com'] }).expect(400);
    assert.equal(res.body.error.code, 'INVALID_URL');
  });

  it('returns 400 INVALID_JSON for a malformed JSON body', async () => {
    const { api } = makeApp();
    const res = await api
      .post('/api/links')
      .set('Content-Type', 'application/json')
      .send('{"url": "https://example.com",')
      .expect(400);
    assert.deepEqual(res.body, {
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' },
    });
  });

  it('returns 400 when the body is not a JSON object', async () => {
    const { api } = makeApp();
    const noBody = await api.post('/api/links').expect(400);
    assert.equal(noBody.body.error.code, 'INVALID_BODY');

    const array = await api.post('/api/links').send(['https://example.com']).expect(400);
    assert.equal(array.body.error.code, 'INVALID_BODY');
  });

  it('returns 413 for bodies over 10kb', async () => {
    const { api } = makeApp();
    const res = await api
      .post('/api/links')
      .send({ url: 'https://example.com', padding: 'x'.repeat(11 * 1024) })
      .expect(413);
    assert.equal(res.body.error.code, 'PAYLOAD_TOO_LARGE');
  });
});
