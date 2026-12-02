import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLink, makeApp } from './helpers.js';

describe('GET /:code', () => {
  it('redirects with 302 (not 301) to the target URL', async () => {
    const { api } = makeApp();
    const link = await createLink(api, { url: 'https://example.com/target' });

    const res = await api.get(`/${link.code}`).expect(302);
    assert.equal(res.headers.location, 'https://example.com/target');
    assert.equal(res.headers['cache-control'], 'no-store');
  });

  it('counts every click and records the last click time', async () => {
    const { api } = makeApp();
    const link = await createLink(api, { url: 'https://example.com' });

    const before = await api.get(`/api/links/${link.code}`).expect(200);
    assert.equal(before.body.clicks, 0);
    assert.equal(before.body.lastClickedAt, null);

    await api.get(`/${link.code}`).expect(302);
    await api.get(`/${link.code}`).expect(302);
    await api.get(`/${link.code}`).expect(302);

    const after = await api.get(`/api/links/${link.code}`).expect(200);
    assert.equal(after.body.clicks, 3);
    assert.match(after.body.lastClickedAt, /^\d{4}-\d{2}-\d{2}T.*Z$/);
  });

  it('works with custom aliases', async () => {
    const { api } = makeApp();
    await createLink(api, { url: 'https://example.com/docs', alias: 'docs' });
    const res = await api.get('/docs').expect(302);
    assert.equal(res.headers.location, 'https://example.com/docs');
  });

  it('does not count HEAD requests', async () => {
    const { api } = makeApp();
    const link = await createLink(api, { url: 'https://example.com' });
    await api.head(`/${link.code}`).expect(302);
    const stats = await api.get(`/api/links/${link.code}`).expect(200);
    assert.equal(stats.body.clicks, 0);
  });

  it('returns an HTML 404 page for an unknown code', async () => {
    const { api } = makeApp();
    const res = await api.get('/doesNotExist').expect(404);
    assert.match(res.headers['content-type'], /html/);
    assert.match(res.text, /doesNotExist/);
  });

  it('returns 404 for codes with an invalid format', async () => {
    const { api } = makeApp();
    await api.get('/ab').expect(404);
    await api.get(`/${'a'.repeat(31)}`).expect(404);
    await api.get('/bad.code').expect(404);
    await api.get('/some/nested/path').expect(404);
  });

  it('HTML-escapes the requested code on the 404 page', async () => {
    const { api } = makeApp();
    const res = await api.get('/%3Cscript%3Ealert(1)%3C%2Fscript%3E').expect(404);
    assert.doesNotMatch(res.text, /<script>/);
  });
});
