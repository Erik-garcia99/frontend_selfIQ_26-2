import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const filename = fileURLToPath(new URL('../src/screens/devices/EquipmentMovePanel.js', import.meta.url));
const code = transformSync(readFileSync(filename, 'utf8'), {
  filename, babelrc: false, configFile: false,
  plugins: [
    [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
    expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
  ],
}).code;

function harness(options = {}) {
  const slots = [], effects = [], calls = [], messages = [], busy = [], cleanups = [];
  let cursor = 0;
  const equipment = {
    kind: 'camera', deviceId: 'cam1', name: 'Cámara bebidas',
    ...options.equipment,
  };
  const state = {
    loading: false, error: '', reload: () => calls.push(['reload']),
    data: [{ id: 's1', name: 'Origen', cameraNodeId: 'cam1' },
      { id: 's2', name: 'Destino', productCount: 2, cameraNodeId: null }],
    ...options.state,
  };
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(effect) {
      const index = cursor++;
      if (!(index in slots)) { slots[index] = true; effects.push(effect); }
    },
  };
  const context = {
    mutate: async (operation, payload) => {
      calls.push([operation, payload]);
      if (options.mutate) return options.mutate(operation, payload);
      return {
        ...payload, lightId: equipment.id, channel: equipment.channel, moved: true,
        fromShelfId: payload.sourceShelfId,
        shelf: { id: payload.shelfId, cameraNodeId: equipment.deviceId },
      };
    },
  };
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return { ...React, ...hooks };
    if (id === 'react-native') return {
      View: ({ children }) => React.createElement('div', null, children),
      Text: ({ children }) => React.createElement('span', null, children),
      Pressable: ({ children, disabled, accessibilityLabel }) => React.createElement('button', { disabled, 'aria-label': accessibilityLabel }, children),
    };
    if (id === './DeviceUI') return { useDevices: () => context, useData: () => state };
    if (id === './DevicesUI') return {
      DevicesNotice: ({ title, children }) => React.createElement('section', null, title, children),
      DevicesAction: ({ children, disabled, loading }) => React.createElement('button', { disabled: disabled || loading }, children),
    };
    if (id.includes('/theme/')) return { registrationStyles: {}, shelvesStyles: {} };
    return require(id);
  };
  mod._compile(code, filename);
  const Panel = mod.exports.default;
  function render() {
    cursor = 0;
    const tree = Panel({
      equipment, source: { id: 's1', name: 'Origen' },
      onMoved: message => messages.push(message), onBusy: value => busy.push(value),
    });
    effects.splice(0).forEach(effect => cleanups.push(effect()));
    return tree;
  }
  function find(predicate, node = render()) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (typeof node.type === 'function') return find(predicate, node.type(node.props));
    for (const child of React.Children.toArray(node.props.children)) {
      const found = find(predicate, child);
      if (found) return found;
    }
    return null;
  }
  function action(label) {
    const node = find(node => node.props.onPress && (node.props.children === label || node.props.accessibilityLabel === label));
    assert.ok(node, `Falta ${label}`);
    return node;
  }
  const confirm = () => {
    action('Destino').props.onPress();
    action('Continuar').props.onPress();
    return action('Confirmar cambio de estante').props.onPress();
  };
  return { render, action, confirm, calls, messages, busy, state,
    html: () => renderToStaticMarkup(render()), unmount: () => cleanups.forEach(cleanup => cleanup?.()) };
}

test('reasignar cámara exige elegir otro estante y confirmar origen/destino', async () => {
  const h = harness();
  assert.match(h.html(), /Estante actual: Origen/);
  assert.equal(h.action('Continuar').props.disabled, true);
  h.action('Destino').props.onPress();
  h.action('Continuar').props.onPress();
  assert.match(h.html(), /De Origen a Destino/);
  assert.match(h.html(), /zonas se quedan en sus estantes/);
  assert.equal(h.calls.length, 0);
  await h.action('Confirmar cambio de estante').props.onPress();
  assert.deepEqual(h.calls[0], ['moveCamera', { deviceId: 'cam1', sourceShelfId: 's1', shelfId: 's2' }]);
  assert.equal(h.messages.length, 1);
  assert.match(h.messages[0], /prepara la cámara/);
});

test('reasignar cámara no ofrece destinos ocupados ni sin productos', () => {
  const h = harness({ state: { data: [
    { id: 's1', name: 'Origen' },
    { id: 's2', name: 'Otra cámara', cameraNodeId: 'other', productCount: 2 },
    { id: 's3', name: 'Sin productos', productCount: 0 },
  ] } });
  assert.equal(h.action('Otra cámara').props.disabled, true);
  assert.equal(h.action('Sin productos').props.disabled, true);
  assert.equal(h.action('Continuar').props.disabled, true);
});

test('reasignar luz confirma los productos que pierde sin trasladarlos ni cambiar su canal', async () => {
  const h = harness({ equipment: { kind: 'light', deviceId: 'guide1', id: 'l1', name: 'Luz 5', channel: 4,
    products: [{ id: 'p1', name: 'Agua' }, { id: 'p2', name: 'Leche (inactivo)' }] } });
  h.action('Destino').props.onPress(); h.action('Continuar').props.onPress();
  assert.match(h.html(), /Agua, Leche \(inactivo\)/);
  assert.match(h.html(), /conservará su canal/);
  await h.action('Confirmar cambio de estante').props.onPress();
  assert.deepEqual(h.calls[0], ['moveLight', {
    deviceId: 'guide1', sourceShelfId: 's1', shelfId: 's2', lightId: 'l1', expectedProductIds: ['p1', 'p2'],
  }]);
  assert.equal(h.messages.length, 1);
});

test('luz puede trasladarse a estante sin productos o con cámara', async () => {
  const h = harness({ equipment: { kind: 'light', deviceId: 'guide1', id: 'l1', channel: 0, products: [] },
    state: { data: [{ id: 's2', name: 'Destino', productCount: 0, cameraNodeId: 'another' }] } });
  assert.equal(h.action('Destino').props.disabled, false);
  await h.confirm();
  assert.equal(h.messages.length, 1);
});

test('carga, error y ausencia de destinos no permiten confirmar', () => {
  for (const state of [{ loading: true }, { error: 'secret server error' }, { data: [] }]) {
    const h = harness({ state });
    assert.equal(h.action('Continuar').props.disabled, true);
    assert.equal(h.calls.length, 0);
    assert.doesNotMatch(h.html(), /secret server error/);
    h.action('Actualizar lista').props.onPress();
    assert.deepEqual(h.calls[0], ['reload']);
  }
});

test('respuestas ajenas, rechazo y timeout no muestran éxito', async () => {
  for (const mutate of [
    async () => ({ deviceId: 'other' }),
    async () => { throw Object.assign(new Error('conflict'), { status: 409 }); },
    async () => { throw new Error('timeout'); },
  ]) {
    const h = harness({ mutate });
    await h.confirm();
    assert.equal(h.messages.length, 0);
    assert.match(h.html(), /No pudimos confirmar|asignación cambió/);
    assert.deepEqual(h.busy, [true, false]);
  }
});

test('doble toque no duplica traslado y desmontar descarta la respuesta tardía', async () => {
  let resolve;
  const gate = new Promise(done => { resolve = done; });
  const h = harness({ mutate: () => gate });
  const first = h.confirm();
  const second = h.action('Confirmar cambio de estante').props.onPress();
  assert.equal(h.calls.length, 1);
  h.unmount();
  resolve({ deviceId: 'cam1', fromShelfId: 's1', shelfId: 's2', moved: true,
    shelf: { id: 's2', cameraNodeId: 'cam1' } });
  await Promise.all([first, second]);
  assert.equal(h.messages.length, 0);
});

test('confirmación de resultado ya aplicado es válida y no exige otro movimiento', async () => {
  const h = harness({ mutate: async (_op, payload) => ({
    deviceId: payload.deviceId, fromShelfId: payload.sourceShelfId, shelfId: payload.shelfId, moved: false,
    shelf: { id: payload.shelfId, cameraNodeId: payload.deviceId },
  }) });
  await h.confirm();
  assert.equal(h.messages.length, 1);
});
