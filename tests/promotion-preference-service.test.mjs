import assert from 'node:assert/strict';
import test from 'node:test';

process.env.EXPO_PUBLIC_API_URL = 'https://example.invalid';
const { getPromotionPreference, savePromotionPreference, validPromotionPreference } =
  await import('../src/services/promotionPreferenceService.js');
const stamp = '2026-12-07T15:00:00.123456+00:00';

test('B2 usa rutas propias, bearer y opt-in estricto por sucursal sin tocar ajustes operativos', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, text: async () => '{"branch_id":"b1","promotions_opt_in":false,"updated_at":null}' };
  };
  try {
    await getPromotionPreference('token', 'tienda/2');
    assert.equal(calls[0].url, 'https://example.invalid/me/notification-preferences?branch_id=tienda%2F2');
    await savePromotionPreference('token', 'tienda/2', false, stamp);
    assert.equal(calls[1].options.method, 'PATCH');
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      branch_id: 'tienda/2', promotions_opt_in: false, expected_updated_at: stamp,
    });
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer token'));
    assert.ok(calls.every(call => !call.url.includes('/auth/me/preferences')));
  } finally { globalThis.fetch = original; }
});

test('B2 valida sucursal, booleano y estado sin inventar consentimiento', () => {
  assert.equal(validPromotionPreference({ branch_id: 'b1', promotions_opt_in: false, updated_at: null }, 'b1'), true);
  assert.equal(validPromotionPreference({ branch_id: 'b1', promotions_opt_in: true, updated_at: stamp }, 'b1'), true);
  for (const data of [
    {}, { branch_id: 'b2', promotions_opt_in: false, updated_at: null },
    { branch_id: 'b1', promotions_opt_in: 'false', updated_at: null },
    { branch_id: 'b1', promotions_opt_in: true, updated_at: null },
    { branch_id: 'b1', promotions_opt_in: true, updated_at: 'invalid' },
  ]) assert.equal(!!validPromotionPreference(data, 'b1'), false);
});
