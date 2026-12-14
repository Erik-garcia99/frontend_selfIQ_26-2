import assert from 'node:assert/strict';
import test from 'node:test';
import { notificationConditions, notificationDate } from '../src/utils/customerNotificationModel.js';

process.env.EXPO_PUBLIC_API_URL = 'https://example.invalid';
const { getNotifications, markNotificationRead, validNotification } = await import('../src/services/notificationService.js');
const { getCustomerProducts } = await import('../src/services/customerService.js');
const stamp = '2026-12-07T18:00:00Z';
const notice = {
  id: 'n1', branch_id: 'b1', branch_name: 'Centro', product_id: 'p1', product_name: 'Café',
  message: 'Condiciones reales de prueba', kind_label: 'Descuento', conditions: { promotion_price: 12.5 },
  starts_at: stamp, ends_at: '2026-12-08T18:00:00Z', delivered_at: stamp,
  status: 'unread', read_at: null, promotion_state: 'current',
};

test('B3 bandeja paginada, lectura persistente y búsqueda exacta usan HTTP compartido', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    const data = options.method === 'POST'
      ? { id: 'n/1', status: 'read', read_at: stamp }
      : { items: [notice], total: 1, unread_count: 1, page: 2, page_size: 5, total_pages: 2 };
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  };
  try {
    await getNotifications('token', { page: 2 });
    assert.equal(calls[0].url, 'https://example.invalid/me/notifications?page=2&page_size=5');
    await markNotificationRead('token', 'n/1');
    assert.equal(calls[1].url, 'https://example.invalid/me/notifications/n%2F1/read');
    assert.equal(calls[1].options.method, 'POST');
    await getCustomerProducts('token', 'b1', { productId: 'p/1' });
    assert.equal(new URL(calls[2].url).searchParams.get('product_id'), 'p/1');
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token'));
  } finally { globalThis.fetch = original; }
});

test('B3 respuestas incompletas, duplicados o lectura sin confirmar no fabrican éxito ni contador', async () => {
  const original = globalThis.fetch;
  try {
    for (const data of [
      {}, { items: [], total: 1, unread_count: -1, page: 1, page_size: 5, total_pages: 1 },
      { items: [notice, notice], total: 2, unread_count: 2, page: 1, page_size: 5, total_pages: 1 },
      { items: [{ ...notice, read_at: null, status: 'read' }], total: 1, unread_count: 0, page: 1, page_size: 5, total_pages: 1 },
    ]) {
      globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify(data) });
      await assert.rejects(() => getNotifications('token'), /confirmar/);
    }
    globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => '{"id":"n1","status":"read","read_at":null}' });
    await assert.rejects(() => markNotificationRead('token', 'n1'), /confirmar/);
  } finally { globalThis.fetch = original; }
});

test('B3 fechas usan zona de tienda y condiciones no inventan precios ni datos de caja', () => {
  assert.equal(validNotification(notice), true);
  assert.equal(validNotification({ ...notice, message: '' }), false);
  assert.notEqual(notificationDate(stamp, 'America/Tijuana'), notificationDate(stamp, 'UTC'));
  assert.equal(notificationDate(null, 'UTC'), 'Fecha sin informar');
  assert.match(notificationDate(stamp, 'zona-invalida'), /UTC/);
  assert.equal(notificationConditions({}), '');
  assert.match(notificationConditions({ promotion_price: 12.5, min_quantity: 2, related_product_name: 'Filtros' }), /\$12\.50.*2.*Filtros|Filtros.*2/);
});
