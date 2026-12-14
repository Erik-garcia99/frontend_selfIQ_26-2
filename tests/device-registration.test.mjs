import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraShelfAvailable, createRegistrationFlow, registrationRoute } from '../src/screens/devices/deviceRegistrationFlow.js';

const gateway = { id: 'main-1', name: 'Principal', online: true };
const camera = { id: 'camera-1', type: 'camera', name: 'Cámara', displayCode: 'AB12' };
const shelf = { id: 'shelf-1', name: 'Bebidas', productCount: 2, cameraNodeId: null };
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };
function harness(overrides = {}) {
  const calls = [], states = [], timers = new Map();
  let nextTimer = 0;
  const handlers = {
    startDiscovery: () => ({ id: 'search-1' }),
    getDiscovery: () => ({ id: 'search-1', status: 'completed', devices: [camera] }),
    stopDiscovery: payload => ({ id: payload.discoveryId, status: 'stopped' }),
    registerDevice: payload => ({ ...camera, id: payload.deviceId, name: payload.name, location: payload.location }),
    getDeviceShelf: () => null,
    linkShelf: payload => ({ ...shelf, id: payload.shelfId, cameraNodeId: payload.deviceId }),
    ...overrides,
  };
  const flow = createRegistrationFlow({
    request: async (operation, payload) => { calls.push([operation, payload]); return handlers[operation](payload); },
    onChange: value => states.push(value),
    schedule: callback => { const id = ++nextTimer; timers.set(id, callback); return id; },
    cancel: id => timers.delete(id),
  });
  return { flow, calls, states, timers, handlers };
}

test('R10 conserva destinos por tipo, sin inventar rutas', () => {
  for (const [type, route] of [['camera', 'camera-detail'], ['guide', 'guide'], ['occupancy', 'aforo-detail'], ['environment', 'aforo-detail']]) {
    assert.equal(registrationRoute(type), route);
  }
  assert.equal(registrationRoute('otro'), 'registered-devices');
});

test('R10 precondiciones, doble toque e inicio sin confirmación', async () => {
  const gate = deferred();
  const h = harness({ startDiscovery: () => gate.promise });
  await h.flow.start(null);
  await h.flow.start({ ...gateway, online: false });
  assert.equal(h.calls.length, 0);
  const first = h.flow.start(gateway);
  await h.flow.start(gateway);
  assert.equal(h.calls.length, 1);
  gate.resolve({});
  await first;
  assert.equal(h.flow.snapshot().phase, 'ready');
  assert.match(h.flow.snapshot().error, /No pudimos iniciar/);
  assert.equal(h.calls.length, 1);
});

test('R10 búsqueda y resultados no navegan ni registran automáticamente una cámara única', async () => {
  const h = harness();
  await h.flow.start(gateway);
  await flush();
  assert.equal(h.flow.snapshot().phase, 'results');
  assert.deepEqual(h.flow.snapshot().devices, [camera]);
  assert.deepEqual(h.calls.map(([op]) => op), ['startDiscovery', 'getDiscovery']);
  h.flow.choose(camera);
  assert.equal(h.flow.snapshot().phase, 'form');
  h.flow.back();
  assert.equal(h.flow.snapshot().phase, 'results');
});

test('R10 distingue resultado vacío, fallo del servidor y respuesta inválida', async () => {
  for (const value of [
    { id: 'search-1', status: 'completed', devices: [] },
    { id: 'search-1', status: 'failed', devices: [] },
    { id: 'other', status: 'completed', devices: [camera] },
    { id: 'search-1', status: 'completed', devices: [{}] },
  ]) {
    const h = harness({ getDiscovery: () => value });
    await h.flow.start(gateway); await flush();
    assert.equal(h.flow.snapshot().phase, value.status === 'completed' && value.id === 'search-1' && !value.devices.length ? 'results' : 'search-error');
    assert.equal(h.flow.snapshot().result, null);
  }
});

test('R10 consulta serializada cada dos segundos y limpieza de temporizador', async () => {
  const response = deferred();
  const h = harness({ getDiscovery: () => response.promise });
  await h.flow.start(gateway);
  assert.equal(h.timers.size, 0);
  response.resolve({ id: 'search-1', status: 'searching', devices: [] });
  await flush();
  assert.equal(h.timers.size, 1);
  await h.flow.stop();
  assert.equal(h.timers.size, 0);
  assert.equal(h.flow.snapshot().phase, 'ready');
});

test('R10 detener exige confirmación, bloquea reinicio y permite reintento', async () => {
  const stop = deferred();
  const h = harness({ stopDiscovery: () => stop.promise });
  await h.flow.start(gateway); await flush();
  const stopping = h.flow.stop();
  await h.flow.stop();
  await h.flow.restart(gateway);
  assert.equal(h.calls.filter(([op]) => op === 'stopDiscovery').length, 1);
  stop.resolve({ id: 'search-1', status: 'unknown' });
  assert.equal(await stopping, false);
  assert.equal(h.flow.snapshot().phase, 'search-error');
  assert.ok(h.flow.snapshot().discovery);
  h.handlers.stopDiscovery = () => ({ id: 'search-1', status: 'stopped' });
  assert.equal(await h.flow.stop(), true);
  assert.equal(h.flow.snapshot().discovery, null);
});

test('R10 no acepta resultados tardíos después de detener', async () => {
  const response = deferred();
  const h = harness({ getDiscovery: () => response.promise });
  await h.flow.start(gateway);
  await h.flow.stop();
  response.resolve({ id: 'search-1', status: 'completed', devices: [camera] });
  await flush();
  assert.equal(h.flow.snapshot().phase, 'ready');
  assert.deepEqual(h.flow.snapshot().devices, []);
});

test('R10 fallo de consulta reintenta la misma sesión, sin abrir otra', async () => {
  const h = harness({ getDiscovery: () => { throw new Error('HTTP interno'); } });
  await h.flow.start(gateway); await flush();
  h.handlers.getDiscovery = () => ({ id: 'search-1', status: 'completed', devices: [camera] });
  h.flow.retry(); h.flow.retry();
  await flush();
  assert.equal(h.flow.snapshot().phase, 'results');
  assert.equal(h.calls.filter(([op]) => op === 'startDiscovery').length, 1);
  assert.equal(h.calls.filter(([op]) => op === 'getDiscovery').length, 2);
});

test('R10 repetir búsqueda primero cierra la anterior', async () => {
  const h = harness();
  await h.flow.start(gateway); await flush();
  await h.flow.restart(gateway); await flush();
  assert.deepEqual(h.calls.map(([op]) => op), ['startDiscovery', 'getDiscovery', 'stopDiscovery', 'startDiscovery', 'getDiscovery']);
});

test('R10 rechaza tipo desconocido y registro vacío; conserva los contratos de alta', async () => {
  const h = harness();
  await h.flow.start(gateway); await flush();
  h.flow.choose({ ...camera, type: 'other' });
  assert.equal(h.flow.snapshot().phase, 'results');
  h.flow.choose(camera);
  await h.flow.register({ name: ' ', shelf });
  assert.equal(h.flow.snapshot().phase, 'form');
  await h.flow.register({ name: ' Cámara entrada ', shelf });
  assert.deepEqual(h.calls.find(([operation]) => operation === 'registerDevice'), ['registerDevice', {
    discoveryId: 'search-1', gatewayId: 'main-1', deviceId: 'camera-1',
    name: 'Cámara entrada',
  }]);
  assert.equal(h.flow.snapshot().phase, 'saved');
});

test('R10 registro con doble toque, error y respuesta ajena nunca finge éxito', async () => {
  const registration = deferred();
  const h = harness({ registerDevice: () => registration.promise });
  await h.flow.start(gateway); await flush(); h.flow.choose(camera);
  const first = h.flow.register({ name: 'Cámara', shelf });
  await h.flow.register({ name: 'Cámara', shelf });
  h.flow.back();
  assert.equal(h.flow.snapshot().phase, 'saving');
  assert.equal(h.calls.filter(([op]) => op === 'registerDevice').length, 1);
  registration.resolve({ ...camera, id: 'otra-camara' });
  await first;
  assert.equal(h.flow.snapshot().phase, 'form');
  assert.equal(h.flow.snapshot().device.id, camera.id);
  assert.equal(h.flow.snapshot().result, null);
  assert.match(h.flow.snapshot().error, /No pudimos confirmar/);
  h.handlers.registerDevice = () => camera;
  await h.flow.register({ name: 'Cámara', shelf });
  assert.equal(h.flow.snapshot().phase, 'saved');
});

test('R10 salir durante el inicio cierra la sesión tardía sin actualizar UI', async () => {
  const response = deferred();
  const h = harness({ startDiscovery: () => response.promise });
  const first = h.flow.start(gateway);
  h.flow.dispose();
  const count = h.states.length;
  response.resolve({ id: 'search-1' });
  await first;
  assert.equal(h.states.length, count);
  assert.deepEqual(h.calls.at(-1), ['stopDiscovery', { discoveryId: 'search-1' }]);
});

test('R10 salir durante consulta descarta respuestas y cierra búsqueda', async () => {
  const response = deferred();
  const h = harness({ getDiscovery: () => response.promise });
  await h.flow.start(gateway);
  h.flow.dispose();
  const count = h.states.length;
  response.resolve({ id: 'search-1', status: 'completed', devices: [camera] });
  await flush();
  assert.equal(h.states.length, count);
  assert.equal(h.calls.at(-1)[0], 'stopDiscovery');
});

test('R10 salir durante registro no publica una confirmación tardía', async () => {
  const response = deferred();
  const h = harness({ registerDevice: () => response.promise });
  await h.flow.start(gateway); await flush(); h.flow.choose(camera);
  const saving = h.flow.register({ name: 'Cámara', shelf });
  h.flow.dispose();
  const count = h.states.length;
  response.resolve(camera);
  await saving;
  assert.equal(h.states.length, count);
  assert.equal(h.flow.snapshot().result, null);
});

test('R10 una sesión expirada permite volver al inicio sin fingir ACK físico', async () => {
  const h = harness({ stopDiscovery: () => { throw Object.assign(new Error('expired'), { status: 404 }); } });
  await h.flow.start(gateway); await flush();
  assert.equal(await h.flow.stop(), true);
  assert.equal(h.flow.snapshot().phase, 'ready');
});

test('R10 detener durante preparación espera el ID y cierra sin iniciar consultas', async () => {
  const response = deferred();
  const h = harness({ startDiscovery: () => response.promise });
  const starting = h.flow.start(gateway);
  await h.flow.stop();
  assert.equal(h.flow.snapshot().phase, 'stopping');
  response.resolve({ id: 'search-1' });
  await starting;
  assert.equal(h.flow.snapshot().phase, 'ready');
  assert.deepEqual(h.calls.map(([op]) => op), ['startDiscovery', 'stopDiscovery']);
});

test('R10 cámara exige estante con productos y no desplaza otra cámara', async () => {
  assert.equal(cameraShelfAvailable(shelf, camera.id), true);
  for (const invalid of [null, { ...shelf, productCount: 0 }, { ...shelf, cameraNodeId: 'otra' }]) {
    assert.equal(cameraShelfAvailable(invalid, camera.id), false);
    const h = harness();
    await h.flow.start(gateway); await flush(); h.flow.choose(camera);
    await h.flow.register({ name: 'Entrada', shelf: invalid });
    assert.equal(h.calls.filter(([op]) => op === 'registerDevice').length, 0);
  }
});

test('R10 alta de cámara confirma el vínculo real antes de ofrecer configuración', async () => {
  const link = deferred();
  const h = harness({ linkShelf: () => link.promise });
  await h.flow.start(gateway); await flush(); h.flow.choose(camera);
  const saving = h.flow.register({ name: 'Entrada', shelf });
  await flush();
  assert.equal(h.flow.snapshot().phase, 'saving');
  assert.equal(h.flow.snapshot().registered.id, camera.id);
  assert.equal(h.flow.snapshot().result, null);
  link.resolve({ ...shelf, cameraNodeId: camera.id });
  await saving;
  assert.equal(h.flow.snapshot().phase, 'saved');
  assert.equal(h.flow.snapshot().shelf.id, shelf.id);
});

test('R10 un fallo parcial reintenta el vínculo sin volver a registrar la cámara', async () => {
  const h = harness({ linkShelf: () => { throw Object.assign(new Error('busy'), { status: 409 }); } });
  await h.flow.start(gateway); await flush(); h.flow.choose(camera);
  await h.flow.register({ name: 'Entrada', shelf });
  assert.equal(h.flow.snapshot().phase, 'form');
  assert.equal(h.flow.snapshot().registered.id, camera.id);
  assert.match(h.flow.snapshot().error, /cámara ya está agregada/);
  h.flow.back();
  assert.equal(h.flow.snapshot().phase, 'form');
  h.handlers.linkShelf = () => ({ ...shelf, cameraNodeId: camera.id });
  await h.flow.register({ name: 'Entrada', shelf });
  assert.equal(h.flow.snapshot().phase, 'saved');
  assert.equal(h.calls.filter(([op]) => op === 'registerDevice').length, 1);
});

test('R10 vínculo aplicado con respuesta perdida se reconcilia sin repetir PUT', async () => {
  let linked = false;
  const h = harness({
    getDeviceShelf: () => linked ? { ...shelf, cameraNodeId: camera.id } : null,
    linkShelf: () => { linked = true; throw new Error('lost_response'); },
  });
  await h.flow.start(gateway); await flush(); h.flow.choose(camera);
  await h.flow.register({ name: 'Entrada', shelf });
  await h.flow.register({ name: 'Entrada', shelf });
  assert.equal(h.flow.snapshot().phase, 'saved');
  assert.equal(h.calls.filter(([op]) => op === 'linkShelf').length, 1);
  assert.equal(h.calls.filter(([op]) => op === 'registerDevice').length, 1);
});

test('R10 respuesta de vínculo ajena o incompleta nunca confirma el proceso', async () => {
  for (const value of [{ ...shelf, cameraNodeId: 'otra' }, { id: shelf.id }, null]) {
    const h = harness({ linkShelf: () => value });
    await h.flow.start(gateway); await flush(); h.flow.choose(camera);
    await h.flow.register({ name: 'Entrada', shelf });
    assert.equal(h.flow.snapshot().phase, 'form');
    assert.equal(h.flow.snapshot().result, null);
  }
});

test('R10 guía y aforo se registran con nombre, sin ubicación ficticia ni vínculo de cámara', async () => {
  for (const type of ['guide', 'occupancy', 'environment']) {
    const device = { ...camera, type };
    const h = harness({
      getDiscovery: () => ({ id: 'search-1', status: 'completed', devices: [device] }),
      registerDevice: () => device,
    });
    await h.flow.start(gateway); await flush(); h.flow.choose(device);
    await h.flow.register({ name: 'Equipo entrada' });
    assert.equal(h.flow.snapshot().phase, 'saved');
    assert.equal(h.calls.some(([op]) => op === 'linkShelf'), false);
    assert.equal('location' in h.calls.find(([op]) => op === 'registerDevice')[1], false);
  }
});
