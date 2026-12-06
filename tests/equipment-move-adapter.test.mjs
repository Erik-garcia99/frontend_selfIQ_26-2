import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';

let response;
const calls = [];
class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
globalThis.__equipmentMoveHttp = {
  API_BASE_URL: 'https://invalid.example',
  ApiError,
  apiRequest: async (...args) => { calls.push(args); return response; },
};
const source = readFileSync(new URL('../src/services/deviceAdapter.js', import.meta.url), 'utf8')
  .replace("import { apiRequest, ApiError, API_BASE_URL } from './http.js';",
    'const { apiRequest, ApiError, API_BASE_URL } = globalThis.__equipmentMoveHttp;');
const { deviceAdapter } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
delete globalThis.__equipmentMoveHttp;
const base = { branchId: 'b/a', deviceId: 'd/a', sourceShelfId: 'old', shelfId: 'new', accessToken: 'test' };
const cameraResult = () => ({
  deviceId: base.deviceId, fromShelfId: 'old', shelfId: 'new', moved: true,
  shelf: { id: 'new', cameraNodeId: base.deviceId },
});
const lightResult = () => ({
  deviceId: base.deviceId, lightId: 'l/a', fromShelfId: 'old', shelfId: 'new', channel: 0, moved: true,
});

test('adapter de reasignación de cámara transmite origen/destino y valida respuesta real', async () => {
  response = cameraResult();
  assert.deepEqual(await deviceAdapter.moveCamera(base), response);
  assert.deepEqual(calls.at(-1), [
    '/branches/b%2Fa/devices/d%2Fa/shelf/move',
    { method: 'POST', accessToken: 'test', body: { source_shelf_id: 'old', shelf_id: 'new' } },
  ]);
});

test('adapter de cámara rechaza ID ajeno, destino incompleto y ausencia de confirmación', async () => {
  for (const value of [null, {}, { ...cameraResult(), deviceId: 'other' },
    { ...cameraResult(), fromShelfId: 'other' }, { ...cameraResult(), moved: undefined },
    { ...cameraResult(), shelf: { id: 'new', cameraNodeId: 'other' } }]) {
    response = value;
    await assert.rejects(() => deviceAdapter.moveCamera(base), error => error.status === 502);
  }
});

test('adapter de luz conserva identidad del canal y confirma productos que se desvinculan', async () => {
  response = lightResult();
  const args = { ...base, lightId: 'l/a', expectedProductIds: ['p1', 'p2'] };
  assert.deepEqual(await deviceAdapter.moveLight(args), response);
  assert.deepEqual(calls.at(-1), [
    '/branches/b%2Fa/devices/d%2Fa/lights/l%2Fa/move',
    { method: 'POST', accessToken: 'test',
      body: { source_shelf_id: 'old', shelf_id: 'new', expected_product_ids: ['p1', 'p2'] } },
  ]);
});

test('adapter de luz no acepta otro LED, canal inválido ni respuesta sin moved', async () => {
  for (const value of [null, { ...lightResult(), lightId: 'other' }, { ...lightResult(), shelfId: 'other' },
    { ...lightResult(), channel: -1 }, { ...lightResult(), channel: null }, { ...lightResult(), moved: undefined }]) {
    response = value;
    await assert.rejects(() => deviceAdapter.moveLight({ ...base, lightId: 'l/a', expectedProductIds: [] }),
      error => error.status === 502);
  }
});
