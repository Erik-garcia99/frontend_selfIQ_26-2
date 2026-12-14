import assert from 'node:assert/strict';
import test from 'node:test';
import { createCustomerNotificationPoller } from '../src/utils/customerNotificationPoller.js';

const flush = () => new Promise(done => setImmediate(done));
function harness(load) {
  const timers = new Map(), states = [];
  let id = 0, calls = 0;
  const poller = createCustomerNotificationPoller({
    load: () => { calls++; return load(calls); }, onChange: state => states.push(state),
    setTimer: (callback, ms) => { timers.set(++id, { callback, ms }); return id; },
    clearTimer: id => timers.delete(id),
  });
  return { poller, timers, states, get calls() { return calls; } };
}

test('B3 solo consulta activo, cada 30 s y al volver; detener limpia temporizadores', async () => {
  const h = harness(async () => ({ unread_count: 2 }));
  h.poller.refresh(); await flush(); assert.equal(h.calls, 0);
  h.poller.setActive(true); await flush();
  assert.equal(h.calls, 1);
  assert.equal([...h.timers.values()][0].ms, 30000);
  h.poller.setActive(false); h.poller.refresh(); await flush();
  assert.equal(h.calls, 1);
  assert.equal(h.timers.size, 0);
  h.poller.setActive(true); await flush();
  assert.equal(h.calls, 2);
  h.poller.stop();
  assert.equal(h.timers.size, 0);
});

test('B3 un fallo conserva el último contador confirmado y no lo convierte en cero', async () => {
  const h = harness(async n => { if (n > 1) throw new Error('HTTP 500'); return { unread_count: 4 }; });
  h.poller.setActive(true); await flush();
  h.poller.refresh(); await flush();
  assert.equal(h.states.at(-1).data.unread_count, 4);
  assert.equal(h.states.at(-1).error, true);
  assert.equal(h.states.at(-1).revision, 1);
  h.poller.stop();
});

test('B3 respuesta tardía tras pausa o desmontaje no escribe estado', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const h = harness(() => pending);
  h.poller.setActive(true);
  const count = h.states.length;
  h.poller.setActive(false); h.poller.stop();
  resolve({ unread_count: 9 }); await flush();
  assert.equal(h.states.length, count);
});

test('B3 refrescar mientras consulta en curso agenda otra lectura sin consultas solapadas', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const h = harness(n => n === 1 ? pending : Promise.resolve({ unread_count: 0 }));
  h.poller.setActive(true); h.poller.refresh();
  assert.equal(h.calls, 1);
  resolve({ unread_count: 1 }); await flush(); await flush();
  assert.equal(h.calls, 2);
  assert.equal(h.states.at(-1).data.unread_count, 0);
  assert.equal(h.states.at(-1).revision, 2);
  h.poller.stop();
});
