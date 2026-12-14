import assert from 'node:assert/strict';
import test from 'node:test';
import {
  KIND_PLACEHOLDERS, PROMOTION_KINDS, STATUS_LABELS, buildConditions, buildPromotionPayload,
  describeConditions, emptyPromotionForm, formFromPromotion, formatRange, kindLabel, kindNeeds,
  parseLocalDateTime, toIsoWithOffset, toLocalInputs, validatePromotionForm,
} from '../src/utils/promotionModel.js';

process.env.EXPO_PUBLIC_API_URL = 'https://example.invalid';
const {
  listPromotions, createPromotion, getPromotion, updatePromotion, publishPromotion, cancelPromotion,
} = await import('../src/services/promotionService.js');

function baseForm(overrides = {}) {
  return {
    ...emptyPromotionForm(),
    productId: 'p-1',
    productName: 'Leche entera',
    kind: 'otro',
    startDate: '2026-12-10',
    startTime: '09:00',
    endDate: '2026-12-20',
    endTime: '18:00',
    message: 'Promoción de prueba',
    ...overrides,
  };
}

test('el catálogo de tipos y estados es el acordado con el backend', () => {
  assert.deepEqual(PROMOTION_KINDS.map(kind => kind.value),
    ['descuento', 'dos_por_uno', 'complementario', 'lealtad', 'regla_compra', 'del_dia', 'otro']);
  assert.equal(kindLabel('dos_por_uno'), '2 × 1');
  assert.equal(kindLabel('desconocido'), 'desconocido');
  assert.deepEqual(kindNeeds('regla_compra'), ['min_quantity']);
  assert.equal(STATUS_LABELS.draft, 'Borrador');
  assert.ok(KIND_PLACEHOLDERS.otro);
});

test('las fechas locales se validan y se envían con desfase explícito', () => {
  assert.ok(parseLocalDateTime('2026-12-10', '09:30') instanceof Date);
  assert.equal(parseLocalDateTime('2026-02-31', '10:00'), null, 'rechaza fechas imposibles');
  assert.equal(parseLocalDateTime('2026-12-10', '24:00'), null);
  assert.equal(parseLocalDateTime('10/12/2026', '09:00'), null);
  const iso = toIsoWithOffset(parseLocalDateTime('2026-12-31', '18:30'));
  assert.match(iso, /^2026-12-31T18:30:00[+-]\d{2}:\d{2}$/);
  const inputs = toLocalInputs(iso);
  assert.equal(inputs.date, '2026-12-31');
  assert.equal(inputs.time, '18:30');
});

test('el formulario exige producto, fechas coherentes y mensaje breve', () => {
  const empty = validatePromotionForm({ ...emptyPromotionForm(), startDate: '', startTime: '' });
  for (const key of ['product', 'starts', 'message', 'promotionPrice']) assert.ok(empty[key], key);

  assert.deepEqual(validatePromotionForm(baseForm()), {});
  assert.equal(validatePromotionForm(baseForm({ endDate: '2026-12-01' })).ends,
    'La fecha de fin debe ser posterior a la de inicio.');
  assert.equal(validatePromotionForm(baseForm({ message: '   ' })).message,
    'Escribe un mensaje breve para el cliente.');
  assert.ok(validatePromotionForm(baseForm({ message: 'x'.repeat(281) })).message);
});

test('el descuento exige precio; «Del día» puede ir sin precio', () => {
  assert.ok(validatePromotionForm(baseForm({ kind: 'descuento' })).promotionPrice);
  assert.equal(validatePromotionForm(baseForm({ kind: 'del_dia' })).promotionPrice, undefined);
  assert.ok(validatePromotionForm(baseForm({ kind: 'del_dia', promotionPrice: '-3' })).promotionPrice);
  assert.equal(validatePromotionForm(baseForm({ kind: 'descuento', promotionPrice: '12.5' })).promotionPrice, undefined);
});

test('regla por compra y complementario validan sus campos propios', () => {
  assert.ok(validatePromotionForm(baseForm({ kind: 'regla_compra', minQuantity: '0' })).minQuantity);
  assert.equal(validatePromotionForm(baseForm({ kind: 'regla_compra', minQuantity: '3' })).minQuantity, undefined);
  assert.ok(validatePromotionForm(baseForm({ kind: 'complementario' })).relatedProduct);
});

test('las condiciones enviadas corresponden al tipo elegido', () => {
  assert.deepEqual(buildConditions('dos_por_uno', { promotionPrice: '10', minQuantity: '2' }), {});
  assert.deepEqual(buildConditions('descuento', { promotionPrice: '10.5' }), { promotion_price: 10.5 });
  assert.deepEqual(buildConditions('regla_compra', { minQuantity: '2' }), { min_quantity: 2 });
  assert.deepEqual(buildConditions('complementario', { relatedProductId: 'p-2' }),
    { related_product_id: 'p-2' });
  const payload = buildPromotionPayload(baseForm({ kind: 'descuento', promotionPrice: '9' }));
  assert.equal(payload.product_id, 'p-1');
  assert.equal(payload.message, 'Promoción de prueba');
  assert.deepEqual(payload.conditions, { promotion_price: 9 });
  assert.match(payload.starts_at, /^2026-12-10T09:00:00[+-]\d{2}:\d{2}$/);
});

test('el modelo resume una promoción existente sin inventar datos', () => {
  const form = formFromPromotion({
    id: 'pr-1', version: 4, product_id: 'p-1', product_name: 'Café', product_sku: 'C-1',
    kind: 'descuento', starts_at: '2026-12-10T09:00:00-08:00', ends_at: '2026-12-20T18:00:00-08:00',
    message: 'Hoy', conditions: { promotion_price: 12, min_quantity: 2 },
  });
  assert.equal(form.mode, 'edit');
  assert.equal(form.version, 4);
  assert.equal(form.promotionPrice, '12');
  assert.equal(form.minQuantity, '2');
  assert.deepEqual(describeConditions({ conditions: { promotion_price: 12, min_quantity: 2 } }),
    ['Precio promocional: 12', 'Cantidad mínima: 2']);
  assert.ok(formatRange({ starts_at: '2026-12-10T09:00:00-08:00', ends_at: '2026-12-20T18:00:00-08:00' })
    .includes('–'));
  assert.equal(formatRange({}), 'Sin fecha – Sin fecha');
});

function mockFetch(response = '{}') {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, text: async () => response };
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test('listar promociones usa la sucursal, filtros y bearer', async () => {
  const mock = mockFetch('{"items":[],"total":0,"page":1,"page_size":10,"total_pages":1}');
  try {
    await listPromotions('token', 'b-1', { q: 'leche', status: 'draft', page: 2, pageSize: 5 });
    const { url, options } = mock.calls[0];
    assert.ok(url.startsWith('https://example.invalid/branches/b-1/promotions?'));
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('q'), 'leche');
    assert.equal(parsed.searchParams.get('status'), 'draft');
    assert.equal(parsed.searchParams.get('page'), '2');
    assert.equal(parsed.searchParams.get('page_size'), '5');
    assert.equal(options.headers.Authorization, 'Bearer token');
  } finally { mock.restore(); }
});

test('crear, editar, publicar y cancelar usan método y ruta correctos', async () => {
  const mock = mockFetch('{"id":"pr-1"}');
  try {
    await createPromotion('token', 'b-1', { product_id: 'p-1', kind: 'otro' });
    await getPromotion('token', 'b-1', 'pr-1');
    await updatePromotion('token', 'b-1', 'pr-1', { version: 2, message: 'Nuevo' });
    await publishPromotion('token', 'b-1', 'pr-1');
    await cancelPromotion('token', 'b-1', 'pr-1');

    assert.equal(mock.calls[0].options.method, 'POST');
    assert.equal(mock.calls[0].url, 'https://example.invalid/branches/b-1/promotions');
    assert.deepEqual(JSON.parse(mock.calls[0].options.body), { product_id: 'p-1', kind: 'otro' });

    assert.equal(mock.calls[1].options.method, undefined);
    assert.equal(mock.calls[1].url, 'https://example.invalid/branches/b-1/promotions/pr-1');

    assert.equal(mock.calls[2].options.method, 'PATCH');
    assert.deepEqual(JSON.parse(mock.calls[2].options.body), { version: 2, message: 'Nuevo' });

    assert.equal(mock.calls[3].options.method, 'POST');
    assert.equal(mock.calls[3].url, 'https://example.invalid/branches/b-1/promotions/pr-1/publish');

    assert.equal(mock.calls[4].options.method, 'POST');
    assert.equal(mock.calls[4].url, 'https://example.invalid/branches/b-1/promotions/pr-1/cancel');
  } finally { mock.restore(); }
});

test('sin sucursal o promoción no se llama al servidor', () => {
  assert.throws(() => listPromotions('token', ''), /sucursal/);
  assert.throws(() => publishPromotion('token', 'b-1', ''), /promoción/);
});
