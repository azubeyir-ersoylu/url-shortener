import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_URL, createLink, makeApp } from './helpers.js';

describe('GET /api/links/:code', () => {
  it('returns stats for a link', async () => {
    const { api } = makeApp();
    const link = await createLink(api, { url: 'https://example.com', alias: 'stats' });
    const res = await api.get('/api/links/stats').expect(200);
    assert.deepEqual(res.body, {
      code: 'stats',
      shortUrl: `${BASE_URL}/stats`,
      url: 'https://example.com/',
      clicks: 0,
      createdAt: link.createdAt,
      lastClickedAt: null,
    });
  });

  it('returns 404 JSON for an unknown code', async () => {
    const { api } = makeApp();
    const res = await api.get('/api/links/nope123').expect(404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });
});

describe('GET /api/links (pagination)', () => {
  async function seed(api, n) {
    for (let i = 1; i <= n; i++) {
      await createLink(api, { url: `https://example.com/${i}`, alias: `link-${i}` });
    }
  }

  it('lists links newest first with default page and limit', async () => {
    const { api } = makeApp();
    await seed(api, 3);
    const res = await api.get('/api/links').expect(200);
    assert.equal(res.body.page, 1);
    assert.equal(res.body.limit, 20);
    assert.equal(res.body.total, 3);
    assert.deepEqual(
      res.body.items.map((l) => l.code),
      ['link-3', 'link-2', 'link-1'],
    );
  });

  it('paginates with page and limit', async () => {
    const { api } = makeApp();
    await seed(api, 5);

    const page1 = await api.get('/api/links?page=1&limit=2').expect(200);
    assert.deepEqual(page1.body.items.map((l) => l.code), ['link-5', 'link-4']);
    assert.equal(page1.body.total, 5);

    const page3 = await api.get('/api/links?page=3&limit=2').expect(200);
    assert.deepEqual(page3.body.items.map((l) => l.code), ['link-1']);

    const beyond = await api.get('/api/links?page=10&limit=2').expect(200);
    assert.deepEqual(beyond.body.items, []);
    assert.equal(beyond.body.total, 5);
  });

  it('returns an empty list when there are no links', async () => {
    const { api } = makeApp();
    const res = await api.get('/api/links').expect(200);
    assert.deepEqual(res.body, { items: [], page: 1, limit: 20, total: 0 });
  });

  for (const query of [
    'page=0',
    'page=-1',
    'page=abc',
    'page=1.5',
    'limit=0',
    'limit=101',
    'limit=x',
    'page=1&page=2',
  ]) {
    it(`returns 400 for invalid pagination: ?${query}`, async () => {
      const { api } = makeApp();
      const res = await api.get(`/api/links?${query}`).expect(400);
      assert.equal(res.body.error.code, 'INVALID_PAGINATION');
    });
  }

  it('accepts the maximum limit of 100', async () => {
    const { api } = makeApp();
    const res = await api.get('/api/links?limit=100').expect(200);
    assert.equal(res.body.limit, 100);
  });
});

describe('DELETE /api/links/:code', () => {
  it('deletes a link and returns 204', async () => {
    const { api } = makeApp();
    const link = await createLink(api, { url: 'https://example.com' });

    const res = await api.delete(`/api/links/${link.code}`).expect(204);
    assert.equal(res.text, '');

    await api.get(`/api/links/${link.code}`).expect(404);
    await api.get(`/${link.code}`).expect(404);
  });

  it('returns 404 when the link does not exist', async () => {
    const { api } = makeApp();
    const res = await api.delete('/api/links/missing').expect(404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('frees the alias for reuse after deletion', async () => {
    const { api } = makeApp();
    await createLink(api, { url: 'https://example.com', alias: 'reuse' });
    await api.delete('/api/links/reuse').expect(204);
    await createLink(api, { url: 'https://example.org', alias: 'reuse' });
  });
});
