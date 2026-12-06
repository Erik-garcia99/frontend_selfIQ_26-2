import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as calibration from '../src/utils/calibration.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const sourceCache = new Map();
const rn = {
  StyleSheet: { create: value => value, absoluteFill: {}, hairlineWidth: 1 },
  Platform: { OS: 'android' },
  View: ({ children }) => React.createElement('div', null, children),
  Text: ({ children }) => React.createElement('span', null, children),
  ScrollView: ({ children }) => React.createElement('section', null, children),
  KeyboardAvoidingView: ({ children }) => React.createElement('div', null, children),
  Modal: ({ children }) => React.createElement('aside', null, children),
  Pressable: ({ children }) => React.createElement('button', null, children),
  TouchableOpacity: ({ children }) => React.createElement('button', null, children),
  TextInput: () => React.createElement('input'),
  Image: () => React.createElement('img', { alt: 'Foto' }),
  ActivityIndicator: () => React.createElement('i', null, 'Cargando'),
  PanResponder: { create: handlers => ({ panHandlers: handlers }) },
};
rn.Image.getSize = (_uri, ok) => ok(640, 480);

function harness(screen, options = {}) {
  let slots = [], cursor = 0, pendingEffects = [], cleanups = [], now = 1000;
  const calls = [], routes = [], intervals = [], timers = [], modules = new Map();
  const device = { id: 'cam1', type: 'camera', name: 'Entrada', location: 'Acceso' };
  const context = {
    branchId: 'b1', device, zone: null, draft: {}, result: null,
    selectDevice: value => { context.device = value; },
    setZone: value => { context.zone = value; },
    setResult: value => { context.result = value; },
    mutate: async (operation, payload) => {
      calls.push([operation, payload]);
      return { id: 'cam1', ...payload };
    }, ...options.context,
  };
  const adapter = {
    getDeviceShelf: async () => ({ id: 's1', name: 'Bebidas' }),
    listRois: async () => ({ version: 4, rois: [{ id: 'r1', name: 'Agua', product_id: 'p1', product_name: 'Botella', x: 0.1, y: 0.1, w: 0.2, h: 0.2 }] }),
    listProducts: async () => [{ id: 'p1', name: 'Botella', sku: 'A1' }],
    fetchSnapshot: async () => ({ uri: 'photo', fingerprint: 'old', capturedAt: 'old' }),
    requestSnapshot: async () => { calls.push(['requestSnapshot']); },
    updateShelf: async data => ({ id: 's1', ...data }),
    ...options.adapter,
  };
  const service = {
    listSessions: async () => ({ items: [] }),
    getSession: async () => options.session || { id: 'session1', state: 'draft', sessionVersion: 2, references: [] },
    createSession: async data => { calls.push(['createSession', data]); return { id: 'session1', state: 'draft', sessionVersion: 1, references: [] }; },
    capture: async data => { calls.push(['capture', data]); return { state: 'draft' }; },
    commit: async data => { calls.push(['commit', data]); return { state: 'committing' }; },
    cancel: async data => { calls.push(['cancel', data]); return { state: 'cancel_pending' }; },
    fetchImage: async () => ({ uri: 'reference' }),
    ...options.service,
  };
  const depsEqual = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, next => { slots[i].value = typeof next === 'function' ? next(slots[i].value) : next; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
    },
    useMemo(fn, deps) {
      const i = cursor++;
      if (!slots[i] || !depsEqual(slots[i].deps, deps)) slots[i] = { value: fn(), deps };
      return slots[i].value;
    },
    useCallback(fn, deps) { return hooks.useMemo(() => fn, deps); },
    useEffect(fn, deps) {
      const i = cursor++;
      if (!slots[i] || !depsEqual(slots[i].deps, deps)) {
        slots[i] = { deps };
        pendingEffects.push(() => { cleanups[i]?.(); cleanups[i] = fn(); });
      }
    },
  };
  function load(relative) {
    if (modules.has(relative)) return modules.get(relative).exports;
    const filename = fileURLToPath(new URL(`../src/${relative}.js`, import.meta.url));
    const mod = new Module(filename);
    modules.set(relative, mod);
    mod.filename = filename;
    mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return rn;
      if (id === './DeviceUI') return { useDevices: () => context, useData: () => ({ loading: false, data: [], error: '', reload: () => {} }), useSave: () => ({}), deviceLabel: value => value?.name || 'Cámara' };
      if (id.endsWith('/AuthContext')) return { useAuth: () => ({ accessToken: 'test' }) };
      if (id.endsWith('/deviceAdapter')) return { deviceAdapter: adapter };
      if (id.endsWith('/calibrationService.js')) return { calibrationService: service };
      if (id.endsWith('/calibration.js')) return calibration;
      if (id.endsWith('/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
      if (id.endsWith('/layout')) return { BottomNav: () => null };
      if (id.endsWith('/account')) return { AccountIcon: () => null };
      if (/\/(ArrowUpRight|CloudOffIcon|BranchSwitcher)$/.test(id)) return { __esModule: true, default: () => null };
      if (id.startsWith('../../theme/')) return load(`theme/${id.split('/').at(-1)}`);
      if (id === './home') return load('theme/home');
      if (id.startsWith('./')) return load(`screens/devices/${id.slice(2)}`);
      return require(id);
    };
    if (!sourceCache.has(filename)) sourceCache.set(filename, transformSync(readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false, plugins: [
        [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
        expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
      ],
    }).code);
    const Clock = class extends Date { static now() { return now; } };
    new Function('require', 'module', 'exports', 'setInterval', 'clearInterval', 'setTimeout', 'Date', sourceCache.get(filename))(
      mod.require, mod, mod.exports, fn => { intervals.push(fn); return fn; },
      () => {}, (fn, ms) => timers.push({ fn, ms }), Clock);
    return mod.exports;
  }
  const Screen = load(`screens/devices/${screen}`).default;
  function render() { cursor = 0; return Screen({ go: route => routes.push(route) }); }
  function visit(node, predicate) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (typeof node.type === 'function') return visit(node.type(node.props), predicate);
    for (const child of React.Children.toArray(node.props.children)) {
      const found = visit(child, predicate);
      if (found) return found;
    }
    return null;
  }
  const find = predicate => visit(render(), predicate);
  const action = label => {
    const found = find(node => node.props.onPress && (node.props.accessibilityLabel === label || node.props.label === label || node.props.children === label));
    assert.ok(found, `Falta acción ${label}`);
    return found;
  };
  const flush = async () => {
    for (let i = 0; i < 10; i++) {
      render();
      const effects = pendingEffects; pendingEffects = [];
      for (const effect of effects) effect();
      for (let j = 0; j < 8; j++) await Promise.resolve();
    }
  };
  return {
    context, calls, routes, find, action, flush, intervals,
    html: () => renderToStaticMarkup(render()),
    tick: async () => { const timer = timers.shift(); assert.ok(timer); now += timer.ms; timer.fn(); await flush(); },
    unmount: () => cleanups.forEach(fn => fn?.()),
  };
}

test('configuración de cámara: editar guarda en contexto, sin pantalla extra de éxito', async () => {
  const h = harness('CameraEditScreen'); await h.flush();
  await h.action('Guardar').props.onPress(); await h.flush();
  assert.match(h.html(), /Cambios guardados/);
  assert.equal(h.routes.length, 0);
  assert.equal(h.calls[0][0], 'updateDevice');
  assert.equal('location' in h.calls[0][1], false);
  assert.doesNotMatch(h.html(), /Ubicación/);
  h.action('Ver cámara').props.onPress();
  assert.equal(h.routes.at(-1), 'camera-detail');
});

test('preparación: zona única preseleccionada, captura y guardado requieren confirmación real', async () => {
  const refs = [{ kind: 'empty', captureId: 'empty1', status: 'ready', imageId: 'img1' }, { kind: 'full', captureId: 'full1', status: 'ready', imageId: 'img2' }];
  let session = { id: 'session1', state: 'empty_ready', sessionVersion: 2, references: [refs[0]] };
  const h = harness('CalibrationScreen', { service: { getSession: async () => session } });
  await h.flush();
  assert.ok(h.action('Tomar foto de zona vacía'));
  await h.action('Tomar foto de zona vacía').props.onPress(); await h.flush();
  assert.match(h.html(), /2. Abastece la zona/);
  session = { ...session, state: 'pair_ready', sessionVersion: 3, references: refs };
  await h.action('Tomar foto').props.onPress(); await h.flush();
  assert.match(h.html(), /3. Revisa las fotos/);
  session = { ...session, state: 'committing' };
  await h.action('Guardar preparación').props.onPress(); await h.flush();
  assert.match(h.html(), /Esperando confirmación de guardado/);
  assert.doesNotMatch(h.html(), /Zona lista/);
  const commit = h.calls.find(([op]) => op === 'commit')[1];
  assert.equal(commit.references.empty.captureId, 'empty1');
  assert.equal(commit.references.full.captureId, 'full1');
  session = { ...session, state: 'active' };
  await h.intervals.at(-1)(); await h.flush();
  assert.match(h.html(), /Zona lista/);
  h.action('Ver cámara').props.onPress();
  assert.equal(h.routes.at(-1), 'camera-detail');
});

test('preparación: reanuda la sesión, confirma cancelación y no declara éxito por un 202', async () => {
  const h = harness('CalibrationScreen', {
    service: {
      listSessions: async () => ({ items: [{ id: 'session1', state: 'draft' }] }),
      getSession: async () => ({ id: 'session1', state: 'cancel_pending', sessionVersion: 3, references: [] }),
    },
  });
  await h.flush();
  assert.match(h.html(), /Esperando confirmación de cancelación/);
  assert.doesNotMatch(h.html(), /Zona lista|Tomar foto de zona vacía/);
  const other = harness('CalibrationScreen'); await other.flush();
  await other.action('Tomar foto de zona vacía').props.onPress(); await other.flush();
  other.action('Cancelar preparación').props.onPress(); await other.flush();
  assert.equal(other.calls.filter(([op]) => op === 'cancel').length, 0);
  await other.action('Confirmar cancelación').props.onPress();
  assert.equal(other.calls.filter(([op]) => op === 'cancel').length, 1);
});

test('preparación: no permite crear sesión si falló la consulta de sesiones anteriores', async () => {
  const h = harness('CalibrationScreen', { service: { listSessions: async () => { throw new Error('offline'); } } });
  await h.flush();
  assert.match(h.html(), /No pudimos consultar la preparación anterior/);
  assert.ok(h.action('Reintentar'));
  assert.doesNotMatch(h.html(), /Tomar foto de zona vacía/);
});

test('zonas: edita producto en panel inferior y bloquea preparación hasta guardar y aplicar', async () => {
  const calls = [];
  const h = harness('ShelfZonesScreen', { context: { mutate: async (op, payload) => {
    calls.push([op, payload]);
    if (op === 'saveRois') return { version: 5, rois: [{ ...payload.rois[0], id: 'r1' }] };
    return { confirmed: true };
  } } });
  await h.flush();
  assert.match(h.html(), /Configurar zonas/);
  // Tocar la zona existente mediante su responder conserva arrastre y selección.
  h.find(node => typeof node.props.onPanResponderGrant === 'function' && Array.isArray(node.props.style)).props.onPanResponderGrant();
  await h.flush();
  h.action('Preparar esta zona'); // disponible antes de editar
  h.action('Elegir producto').props.onPress(); await h.flush();
  assert.match(h.html(), /Elegir producto/);
  h.action('Botella').props.onPress();
  await h.flush();
  assert.doesNotMatch(h.html(), /Preparar esta zona/);
  await h.action('Guardar cambios').props.onPress(); await h.flush();
  assert.deepEqual(calls.map(([op]) => op), ['saveRois', 'applyRois']);
  assert.equal(calls[0][1].baseVersion, 4);
  assert.equal(calls[1][1].version, 5);
  assert.match(h.html(), /Cambios guardados/);
});

test('zonas: no confirma guardado sin ACK y requiere confirmar el borrado total', async () => {
  const h = harness('ShelfZonesScreen', { context: { mutate: async op => op === 'saveRois' ? { version: 5 } : { confirmed: false } } });
  await h.flush();
  await h.action('Guardar cambios').props.onPress(); await h.flush();
  assert.doesNotMatch(h.html(), /Cambios guardados/);
  assert.match(h.html(), /No pudimos comunicarnos|No pudimos guardar/);
  h.find(node => typeof node.props.onPanResponderGrant === 'function' && Array.isArray(node.props.style)).props.onPanResponderGrant();
  await h.flush();
  h.find(node => node.props.onPress && node.props.children?.props?.children === 'Borrar zona').props.onPress();
  await h.flush();
  await h.action('Borrar todas las zonas').props.onPress(); await h.flush();
  assert.match(h.html(), /¿Borrar todas las zonas/);
});

test('zonas: toma foto y espera la llegada en la misma vista', async () => {
  let count = 0;
  const h = harness('ShelfZonesScreen', { adapter: { fetchSnapshot: async () => {
    if (++count === 1) throw { status: 404 };
    return { uri: 'photo', fingerprint: 'new', capturedAt: 'new' };
  } } });
  await h.flush();
  const request = h.action('Tomar foto').props.onPress(); await h.flush();
  assert.match(h.html(), /Esperando foto/);
  await h.tick(); await request;
  assert.match(h.html(), /Arrastra para marcar/);
  assert.equal(h.routes.length, 0);
});

test('eliminación de cámara: cancelar vuelve al detalle y retiro forzado exige otra confirmación', async () => {
  const h = harness('DeleteDeviceScreen', { context: { mutate: async () => { throw new Error('offline'); } } });
  await h.flush();
  h.action('Conservar cámara').props.onPress();
  assert.equal(h.routes.at(-1), 'camera-detail');
  await h.action('Eliminar cámara').props.onPress(); await h.flush();
  h.action('El equipo está ausente').props.onPress(); await h.flush();
  assert.match(h.html(), /conservará su identidad/);
  assert.ok(h.action('Confirmar retiro del registro'));
});

test('zonas: volver con cambios pide descartarlos y no pierde el editor al cancelar', async () => {
  const h = harness('ShelfZonesScreen'); await h.flush();
  h.find(node => typeof node.props.onPanResponderGrant === 'function' && Array.isArray(node.props.style)).props.onPanResponderGrant();
  await h.flush();
  h.find(node => node.props.onPress && node.props.children?.props?.children === 'Borrar zona').props.onPress();
  await h.flush();
  h.action('Volver a Cámara').props.onPress(); await h.flush();
  assert.equal(h.routes.length, 0);
  assert.match(h.html(), /¿Salir sin guardar/);
  h.action('Cerrar').props.onPress(); await h.flush();
  assert.doesNotMatch(h.html(), /¿Salir sin guardar/);
  h.action('Volver a Cámara').props.onPress(); await h.flush();
  h.action('Salir sin guardar').props.onPress();
  assert.equal(h.routes.at(-1), 'camera-detail');
});

test('preparación: doble toque no crea dos sesiones ni dos capturas', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const h = harness('CalibrationScreen', { service: { createSession: async data => {
    h.calls.push(['createSession', data]); await pending;
    return { id: 'session1', state: 'draft', sessionVersion: 1, references: [] };
  } } });
  await h.flush();
  const click = h.action('Tomar foto de zona vacía').props.onPress;
  const first = click(); await click();
  assert.equal(h.calls.filter(([op]) => op === 'createSession').length, 1);
  resolve(); await first; await h.flush();
  assert.equal(h.calls.filter(([op]) => op === 'capture').length, 1);
});

test('zonas: doble toque no duplica guardar/aplicar y el error no habilita preparación', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const calls = [];
  const h = harness('ShelfZonesScreen', { context: { mutate: async (op, payload) => {
    calls.push([op, payload]);
    if (op === 'saveRois') { await pending; return { version: 5 }; }
    return { confirmed: false };
  } } });
  await h.flush();
  const click = h.action('Guardar cambios').props.onPress;
  const first = click(); await click();
  assert.equal(calls.length, 1);
  resolve(); await first; await h.flush();
  assert.deepEqual(calls.map(([op]) => op), ['saveRois', 'applyRois']);
  assert.doesNotMatch(h.html(), /Cambios guardados|Preparar esta zona|Preparar zonas/);
});

test('preparación: varias zonas conservan selección directa y no permiten cambiar durante sesión', async () => {
  const h = harness('CalibrationScreen', {
    context: { zone: { id: 'r2' } },
    adapter: { listRois: async () => ({ rois: [{ id: 'r1', name: 'Agua' }, { id: 'r2', name: 'Pan' }] }) },
  });
  await h.flush();
  assert.equal(h.action('Preparar Pan').props.accessibilityState.selected, true);
  await h.action('Tomar foto de zona vacía').props.onPress(); await h.flush();
  assert.equal(h.calls.find(([op]) => op === 'createSession')[1].roiId, 'r2');
  assert.equal(h.action('Preparar Agua').props.disabled, true);
});
