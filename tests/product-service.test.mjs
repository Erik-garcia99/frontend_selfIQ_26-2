import assert from 'node:assert/strict';
import test from 'node:test';

process.env.EXPO_PUBLIC_API_URL = 'https://example.invalid';
const { deviceAdapter } = await import('../src/services/deviceAdapter.js');
const { getCatalogProduct, updateCatalogProduct } = await import('../src/services/productService.js');
const timestamp = '2026-12-07T12:00:00.123456+00:00';

test('alta envía precio y proveedores, detalle/edición usan las rutas sin POS', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, text: async () => JSON.stringify({
      id: 'p/1', name: 'Pan', sku: 'P', sale_price: 19.95, updated_at: timestamp, suppliers: [{ id: 's1' }],
    }) };
  };
  try {
    await deviceAdapter.createProduct({ accessToken: 'token', branchId: 'b/1', sku: 'P', name: 'Pan', salePrice: '19.95', supplierIds: ['s1'] });
    assert.equal(calls[0].url, 'https://example.invalid/branches/b%2F1/products');
    assert.equal(calls[0].options.method, 'POST');
    assert.deepEqual(JSON.parse(calls[0].options.body), { sku: 'P', name: 'Pan', sale_price: '19.95', supplier_ids: ['s1'] });
    await getCatalogProduct('token', 'b/1', 'p/1');
    assert.equal(calls[1].url, 'https://example.invalid/branches/b%2F1/products/p%2F1');
    const data = { sale_price: '22.45', supplier_ids: [], expected_updated_at: timestamp };
    await updateCatalogProduct('token', 'b/1', 'p/1', data);
    assert.equal(calls[2].options.method, 'PATCH');
    assert.deepEqual(JSON.parse(calls[2].options.body), data);
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token'));
    assert.ok(calls.every(call => !call.url.includes('/api/v1')));
  } finally {
    globalThis.fetch = original;
  }
});

test('alta no confirma precio si el backend anterior lo ignora o devuelve otro importe', async () => {
  const original = globalThis.fetch;
  try {
    for (const extra of [{}, { sale_price: 0, updated_at: timestamp }]) {
      globalThis.fetch = async () => ({ ok: true, status: 201, text: async () => JSON.stringify({ id: 'p1', name: 'Pan', sku: 'P', ...extra }) });
      await assert.rejects(() => deviceAdapter.createProduct({
        accessToken: 'token', branchId: 'b1', sku: 'P', name: 'Pan', salePrice: '19.95',
      }), /no fue confirmado/);
    }
  } finally {
    globalThis.fetch = original;
  }
});
