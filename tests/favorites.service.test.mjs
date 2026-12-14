import assert from 'node:assert/strict';
import test from 'node:test';

process.env.EXPO_PUBLIC_API_URL = 'https://example.invalid';
const { getFavorites, saveFavorite, removeFavorite } = await import('../src/services/favoriteService.js');

test('B1 servicios usan bearer, filtros codificados y ninguna preferencia', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: options.method === 'DELETE' ? 204 : 200, text: async () => options.method === 'DELETE' ? '' : '{"items":[]}' };
  };
  try {
    await getFavorites('token', 'tienda/2', { q: 'café & pan', category: 'Lácteos', page: 2 });
    const url = new URL(calls[0].url);
    assert.equal(url.pathname, '/me/favorites');
    assert.equal(url.searchParams.get('branch_id'), 'tienda/2');
    assert.equal(url.searchParams.get('q'), 'café & pan');
    assert.equal(url.searchParams.get('category'), 'Lácteos');
    assert.equal(url.searchParams.get('page'), '2');
    assert.equal(url.searchParams.get('page_size'), '5');
    await saveFavorite('token', 'producto');
    assert.equal(calls[1].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[1].options.body), { product_id: 'producto' });
    await removeFavorite('token', 'producto/2');
    assert.equal(calls[2].options.method, 'DELETE');
    assert.match(calls[2].url, /\/me\/favorites\/producto%2F2$/);
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token'));
    assert.ok(calls.every(call => !call.url.includes('notification')));
  } finally {
    globalThis.fetch = original;
  }
});

test('B1 listado exige sucursal, no usa una tienda inventada', () => {
  assert.throws(() => getFavorites('token', null), /Selecciona una tienda/);
});
