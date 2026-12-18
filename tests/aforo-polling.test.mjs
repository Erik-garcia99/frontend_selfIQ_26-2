import assert from 'node:assert/strict';
import test from 'node:test';
import { AFORO_POLL_MS, createAforoPoller } from '../src/utils/aforoPolling.js';

const flush = () => new Promise(resolve => setImmediate(resolve));
function harness(load) {
  const timers = new Map(), states = [];
  let id = 0;
  const poller = createAforoPoller({
    load, onChange: state => states.push(state),
    setTimer: (callback, ms) => { timers.set(++id, { callback, ms }); return id; },
    clearTimer: key => timers.delete(key),
  });
  return { poller, timers, states };
}

test('aforo: primera consulta inmediata y siguientes cada 30 segundos', async () => {
  let calls = 0;
  const h = harness(async () => ({ occupancy: ++calls }));
  assert.equal(AFORO_POLL_MS, 30000);
  h.poller.setActive(true); await flush();
  assert.equal(h.states.at(-1).data.occupancy, 1);
  const timer = [...h.timers.values()][0];
  assert.equal(timer.ms, 30000);
  timer.callback(); await flush();
  assert.equal(h.states.at(-1).data.occupancy, 2);
  h.poller.stop();
  assert.equal(h.timers.size, 0);
});

test('aforo: refresco manual no solapa peticiones y un error no inventa cero', async () => {
  let calls = 0, resolve;
  const h = harness(() => {
    calls++;
    if (calls === 1) return Promise.resolve({ occupancy: 2 });
    if (calls === 2) return new Promise(done => { resolve = done; });
    throw new Error('private');
  });
  h.poller.setActive(true); await flush();
  h.poller.refresh();
  h.poller.refresh(); h.poller.refresh();
  assert.equal(calls, 2);
  resolve({ occupancy: 2 }); await flush(); await flush();
  assert.equal(calls, 3);
  assert.equal(h.states.at(-1).data.occupancy, 2);
  assert.match(h.states.at(-1).error, /No se pudo actualizar el aforo/);
  h.poller.stop();
});

test('aforo: pausa, retorno inmediato y respuestas tardías ignoradas tras detener', async () => {
  let resolve, calls = 0;
  const h = harness(() => {
    calls++;
    return new Promise(done => { resolve = done; });
  });
  h.poller.setActive(true);
  h.poller.setActive(false);
  h.poller.refresh();
  assert.equal(calls, 1);
  resolve({ occupancy: 9 }); await flush();
  assert.equal(h.states.at(-1).data, null);
  assert.equal(h.timers.size, 0);
  h.poller.setActive(true);
  assert.equal(calls, 2);
  h.poller.stop();
  resolve({ occupancy: 99 }); await flush();
  assert.equal(h.states.at(-1).data, null);
  assert.equal(h.timers.size, 0);
});
