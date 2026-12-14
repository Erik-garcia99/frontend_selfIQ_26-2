import assert from 'node:assert/strict';
import test from 'node:test';
import { homeReading } from '../src/utils/homeReading.js';

const sample = (field, limit) => ({
  branchId: 'a',
  data: { branch_id: 'a', [field]: 0, measured_at: '2026-12-03T12:00:00Z',
    status: 'ok', age_seconds: 0, stale_after_seconds: limit },
});

for (const [field, limit] of [['occupancy', 20], ['temperature_c', 90]]) {
  test(`${field}: cero real válido y límite de antigüedad recibido del servidor`, () => {
    const state = sample(field, limit);
    assert.equal(homeReading(state, field).value, 0);
    assert.equal(homeReading({ ...state, loading: true }, field).available, true);
    assert.equal(homeReading({ ...state, data: { ...state.data, age_seconds: limit - 1 } }, field).available, true);
    assert.equal(homeReading({ ...state, data: { ...state.data, age_seconds: limit } }, field).available, false);
    assert.equal(homeReading({ ...state, data: { ...state.data, stale_after_seconds: 5, age_seconds: 5 } }, field).available, false);
  });

  test(`${field}: sin lectura vigente no conserva números ni inventa fechas o valores`, () => {
    const state = sample(field, limit);
    for (const patch of [
      { stale: true }, { error: 'sin red' }, { branchId: 'b' }, { data: null },
      { data: { ...state.data, measured_at: null } },
      { data: { ...state.data, measured_at: 'invalid' } },
      { data: { ...state.data, stale_after_seconds: null } },
      { data: { ...state.data, status: 'no_data' } },
      { data: { ...state.data, status: 'invalid' } },
      { data: { ...state.data, [field]: null } },
      { data: { ...state.data, [field]: NaN } },
      { data: { ...state.data, [field]: '10' } },
    ]) {
      const result = homeReading({ ...state, ...patch }, field);
      assert.equal(result.available, false);
      assert.equal(result.value, undefined);
      assert.equal(result.measuredAt, undefined);
    }
  });
}
