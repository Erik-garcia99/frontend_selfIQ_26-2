import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { batteryState } from '../src/utils/battery.js';

test('lleno desde 60 %', () => {
  for (const value of [60, 75, 99.9, 100]) {
    assert.equal(batteryState(value).level, 'full');
    assert.equal(batteryState(value).alert, false);
  }
});

test('medio entre 20 % y menos de 60 %', () => {
  for (const value of [20, 35, 59.9]) {
    assert.equal(batteryState(value).level, 'medium');
    assert.equal(batteryState(value).alert, false);
  }
});

test('vacío y con alerta por debajo de 20 %', () => {
  for (const value of [19.9, 10, 0]) {
    const result = batteryState(value);
    assert.equal(result.level, 'empty');
    assert.equal(result.alert, true);
  }
});

test('sin lectura válida no inventa cero', () => {
  for (const value of [null, undefined, NaN, Infinity, '50']) {
    const result = batteryState(value);
    assert.equal(result.level, 'unknown');
    assert.equal(result.percent, null);
    assert.equal(result.alert, false);
  }
});

test('limita valores fuera de rango', () => {
  assert.equal(batteryState(-5).percent, 0);
  assert.equal(batteryState(150).percent, 100);
});

test('la ficha de aforo consulta y muestra la batería', () => {
  const source = readFileSync(new URL('../src/screens/devices/AforoDetailScreen.js', import.meta.url), 'utf8');
  assert.ok(source.includes('useBattery('));
  assert.ok(source.includes('<BatteryState'));
});
