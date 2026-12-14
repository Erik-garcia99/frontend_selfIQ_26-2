import assert from 'node:assert/strict';
import test from 'node:test';
import { configDraft, numberField, roiConfigBody } from '../src/utils/physicalConfig.js';

const config = { visual_capacity_units: 6, threshold_empty_pct: 5, threshold_low_pct: 25,
  threshold_medium_pct: 60, confirm_samples: 3, virtual_slots_enabled: false,
  slots_rows: null, slots_cols: null, version: 0 };
const productId = '22222222-2222-4222-8222-222222222222';

test('ausencia no se convierte en cero y booleanos conservan tipo', () => {
  const draft = configDraft(config);
  assert.equal(draft.virtual_slots_enabled, false);
  assert.equal(draft.slots_rows, '');
  assert.equal(numberField('', 'Capacidad', { nullable: true }), null);
  assert.throws(() => numberField('', 'Valor'));
});

test('umbrales ordenados, muestras enteras y producto esperado viajan al backend', () => {
  const body = roiConfigBody(configDraft(config), 3, productId);
  assert.equal(body.expected_product_id, productId);
  assert.equal(body.base_version, 3);
  assert.equal(body.visual_capacity_units, 6);
  assert.equal(body.virtual_slots_enabled, false);
  for (const patch of [{ threshold_low_pct: '5' }, { threshold_medium_pct: '100' },
    { confirm_samples: '1.5' }, { visual_capacity_units: '0' }]) {
    assert.throws(() => roiConfigBody({ ...configDraft(config), ...patch }, 0, productId));
  }
});

test('cuadrícula activable, acotada y anulada al desactivar', () => {
  const draft = { ...configDraft(config), virtual_slots_enabled: true, slots_rows: '2', slots_cols: '3' };
  assert.equal(roiConfigBody(draft, 0, productId).slots_cols, 3);
  assert.throws(() => roiConfigBody({ ...draft, slots_rows: '' }, 0, productId));
  assert.throws(() => roiConfigBody({ ...draft, slots_rows: '16', slots_cols: '16' }, 0, productId));
  const disabled = roiConfigBody({ ...draft, virtual_slots_enabled: false }, 0, productId);
  assert.equal(disabled.slots_rows, null);
  assert.equal(disabled.slots_cols, null);
});

process.env.EXPO_PUBLIC_API_URL = 'https://example.invalid';
const { listRoiConfigs, saveRoiConfig } = await import('../src/services/physicalConfigService.js');
test('servicio cloud usa bearer y PUT; no llama a hardware', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, text: async () => '{"application_status":"not_integrated"}' };
  };
  try {
    await listRoiConfigs('test-token', 'branch/one', productId);
    await saveRoiConfig('test-token', 'branch/one', 'roi/one', roiConfigBody(configDraft(config), 0, productId));
    assert.ok(calls[0].url.endsWith(`/branches/branch%2Fone/products/${productId}/roi-configs`));
    assert.equal(calls[1].options.method, 'PUT');
    assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
    assert.equal(JSON.parse(calls[1].options.body).base_version, 0);
    assert.ok(calls[1].url.endsWith('/rois/roi%2Fone/physical-config'));
    assert.equal(calls.some(call => /apply|snapshot|calibration|command|physical-spec/.test(call.url)), false);
  } finally {
    globalThis.fetch = original;
  }
});

test('conflicto del backend no se transforma en guardado exitoso', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 409, text: async () => '{"detail":"Recarga"}' });
  try {
    await assert.rejects(saveRoiConfig('test', 'branch', 'roi', {}),
      error => error.status === 409 && error.message === 'Recarga');
  } finally {
    globalThis.fetch = original;
  }
});
