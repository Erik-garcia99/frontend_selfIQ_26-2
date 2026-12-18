import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { parseAforoCount } from '../src/utils/aforoAdjustment.js';

test('corrección de aforo admite cero y enteros, no vacíos, signos ni decimales', () => {
  assert.equal(parseAforoCount('0'), 0);
  assert.equal(parseAforoCount(' 1 '), 1);
  assert.equal(parseAforoCount('100'), 100);
  for (const text of ['', ' ', '-1', '+1', '1.0', '1e1', '101', 'abc', null])
    assert.equal(parseAforoCount(text), null);
});

test('adaptador exige ACK confirmado del nodo y conserva las lecturas del detalle', async () => {
  let response, calls = [];
  globalThis.__aforoAdapterRequest = async (...args) => { calls.push(args); return response; };
  try {
    const source = readFileSync(new URL('../src/services/deviceAdapter.js', import.meta.url), 'utf8')
      .replace("import { apiRequest, ApiError, API_BASE_URL } from './http.js';", `
        const API_BASE_URL = '';
        class ApiError extends Error {}
        const apiRequest = (...args) => globalThis.__aforoAdapterRequest(...args);
      `);
    const { deviceAdapter } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
    const request = { branchId: 'b1', deviceId: 'd1', occupancy: 1, accessToken: 'token' };
    for (const value of [null, {}, { id: 'd1', applied: true, occupancy: 1 },
      { id: 'd1', node_id: 'other', applied: true, occupancy: 1, req_id: 'req' }]) {
      response = value;
      await assert.rejects(deviceAdapter.adjustOccupancy(request), /no confirmó/);
    }
    response = { id: 'd1', node_id: 'd1', applied: true, occupancy: 1, req_id: 'req' };
    await deviceAdapter.adjustOccupancy(request);
    const [path, options] = calls.at(-1);
    assert.equal(path, '/branches/b1/devices/d1/occupancy/adjust');
    assert.equal(options.method, 'POST');
    assert.deepEqual(options.body, { occupancy: 1 });
    assert.equal(options.timeout, 40000);
    calls = [];
    await assert.rejects(deviceAdapter.adjustOccupancy({ ...request, occupancy: '' }), /entera/);
    assert.equal(calls.length, 0);
    response = { id: 'd1', type: 'occupancy', readings: { occupancy: 0, temperature: 23, humidity: 40 } };
    assert.deepEqual((await deviceAdapter.getDevice(request)).readings, response.readings);
  } finally {
    delete globalThis.__aforoAdapterRequest;
  }
});
