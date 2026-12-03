import test from 'node:test';
import assert from 'node:assert/strict';
import { trackNewAlerts, badgeLabel } from '../src/utils/alertBadgeModel.js';

test('la primera lectura marca las activas como nuevas', () => {
  const result = trackNewAlerts([], [{ id: 'a' }, { id: 'b' }]);
  assert.equal(result.count, 2);
  assert.deepEqual(new Set(result.ids), new Set(['a', 'b']));
});

test('una segunda lectura igual no vuelve a avisar', () => {
  const first = trackNewAlerts([], [{ id: 'a' }]);
  const second = trackNewAlerts(first.ids, [{ id: 'a' }]);
  assert.equal(second.count, 0);
});

test('un episodio nuevo sí avisa; una alerta cerrada deja de contar', () => {
  const first = trackNewAlerts([], [{ id: 'a' }]);
  const second = trackNewAlerts(first.ids, [{ id: 'b' }]);
  assert.equal(second.count, 1);
  assert.deepEqual(new Set(second.ids), new Set(['a', 'b']));
});

test('el historial de ids tiene tope', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ id: `x-${i}` }));
  const result = trackNewAlerts([], many);
  assert.equal(result.count, 300);
  assert.equal(result.ids.length, 200);
});

test('etiqueta del badge', () => {
  assert.equal(badgeLabel(0), '');
  assert.equal(badgeLabel(1), '1');
  assert.equal(badgeLabel(9), '9');
  assert.equal(badgeLabel(12), '9+');
});
