import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

test('Wi-Fi update requires gateway confirmation and never asks for credentials', async () => {
  const source = fs.readFileSync(new URL('../src/services/deviceAdapter.js', import.meta.url), 'utf8');
  // Run the adapter operation itself with a stubbed HTTP boundary.
  const operation = source.match(/async updateDeviceWifi\(\{ gatewayId, accessToken \}\) \{([\s\S]*?)\n  \},/);
  assert.ok(operation);
  let request;
  let response = { ok: true, data: { wifi_update_active: true, tcp_activo: true } };
  const apiRequest = async (path, options) => { request = { path, options }; return response; };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = new AsyncFunction('apiRequest', 'ApiError', 'gatewayId', 'accessToken', operation[1]);
  assert.deepEqual(await run(apiRequest, Error, 'rpi/1', 'token'), response.data);
  assert.equal(request.path, '/gateways/rpi%2F1/commands');
  assert.deepEqual(request.options.body, { command: 'wifi.update' });
  assert.equal(request.options.accessToken, 'token');
  for (const bad of [
    { ok: false, error: 'Raspberry desconectada' },
    { ok: true, data: {} },
    { ok: true, data: { wifi_update_active: true, tcp_activo: false } },
  ]) {
    response = bad;
    await assert.rejects(run(apiRequest, Error, 'rpi', 'token'));
  }
});
