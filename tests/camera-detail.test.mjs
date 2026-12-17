import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { roiOccupancyPresentation } from '../src/utils/roiOccupancy.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
let hooks, context, online, roiState, telemetry, adapter, timers, now;
let selected, routes, calls;
const rn = {
  StyleSheet: { create: styles => styles, hairlineWidth: 1 },
  Text: ({ children }) => React.createElement('span', null, children),
  View: ({ children }) => React.createElement('div', null, children),
  ScrollView: ({ children }) => React.createElement('main', null, children),
  Pressable: ({ children, onPress, disabled, accessibilityLabel }) => React.createElement('button', { onClick: onPress, disabled, 'aria-label': accessibilityLabel }, children),
  TextInput: () => null,
  ActivityIndicator: () => React.createElement('i', null, 'Cargando'),
  Image: ({ accessibilityLabel }) => React.createElement('img', { alt: accessibilityLabel }),
};
function load(relative) {
  const filename = fileURLToPath(new URL(`../src/${relative}.js`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return { ...React, ...hooks };
    if (id === 'react-native') return rn;
    if (id === './DeviceUI') return {
      useDevices: () => context,
      useData: () => roiState,
      statusLabel: d => d.online === true ? 'Conectado' : d.online === false ? 'Sin conexión' : 'Sin información de conexión',
    };
    if (id.endsWith('/AuthContext')) return { useAuth: () => ({ accessToken: 'test' }) };
    if (id.endsWith('/deviceAdapter')) return { deviceAdapter: adapter };
    if (id.endsWith('/useCameraConnection')) return { useCameraConnection: () => ({ online }) };
    if (id.endsWith('/useRoiOccupancy.js')) return { useRoiOccupancy: () => telemetry };
    if (id.endsWith('/roiOccupancy.js')) return { roiOccupancyPresentation };
    if (id.endsWith('/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
    if (id.endsWith('/layout')) return { BottomNav: () => React.createElement('nav', null, 'Inicio · Tienda · Alertas · Cuenta') };
    if (id.endsWith('/account')) return { AccountIcon: () => null };
    if (id.endsWith('/BranchSwitcher')) return { __esModule: true, default: () => null };
    if (/\/(CloudOffIcon|ArrowUpRight|NoReading)$/.test(id)) return { __esModule: true, default: () => React.createElement('svg') };
    if (id.startsWith('../../theme/')) return load(`theme/${id.split('/').at(-1)}`);
    if (id === './home' || id === '../theme/home') return load('theme/home');
    if (id === '../../components/CameraReadingNotice') return load('components/CameraReadingNotice');
    if (id === '../../components/CameraSnapshot') return {
      __esModule: true,
      default: ({ snapshot, ...props }) => React.createElement(rn.Image, { ...props, source: { uri: snapshot.uri } }),
    };
    if (id.startsWith('./')) return load(`screens/devices/${id.slice(2)}`);
    return require(id);
  };
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  });
  // Deterministic capture polling: no real waits or network.
  const Clock = class extends Date { static now() { return now; } };
  new Function('require', 'module', 'exports', 'setTimeout', 'Date', code)(
    mod.require, mod, mod.exports, (fn, ms) => { timers.push({ fn, ms }); }, Clock);
  return mod.exports;
}
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function setup(options = {}) {
  let values = [], cursor = 0, effects = [], cleanups = [];
  selected = null; routes = []; calls = []; timers = []; now = 1000;
  online = options.online ?? null;
  context = {
    branchId: 'b1', device: { id: 'cam1', name: 'Cámara entrada', location: 'Entrada' },
    selectDevice: d => { selected = d; }, setZone: zone => calls.push(['zone', zone.id]), ...options.context,
  };
  roiState = { data: { rois: [] }, loading: false, error: '', reload: () => calls.push('reload'), ...options.roiState };
  telemetry = { reading: null, loading: false, error: '', now, fetchedAt: now, refresh: () => calls.push('refresh'), ...options.telemetry };
  adapter = {
    getDeviceShelf: async () => ({ id: 's1', name: 'Bebidas' }),
    fetchSnapshot: async () => { throw { status: 404 }; },
    requestSnapshot: async () => { calls.push('capture'); },
    ...options.adapter,
  };
  hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = initial;
      return [values[i], next => { values[i] = typeof next === 'function' ? next(values[i]) : next; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = { current: initial };
      return values[i];
    },
    useEffect(fn) {
      const i = cursor++;
      if (!(i in values)) { values[i] = true; effects.push(fn); }
    },
  };
  const Screen = load('screens/devices/CameraDetailScreen').default;
  function render() {
    cursor = 0;
    const wrapper = Screen({ go: route => routes.push(route) });
    return wrapper.type(wrapper.props);
  }
  function find(predicate) {
    let result;
    function visit(node) {
      if (result || !React.isValidElement(node)) return;
      if (predicate(node)) { result = node; return; }
      if (typeof node.type === 'function') { visit(node.type(node.props)); return; }
      React.Children.forEach(node.props.children, visit);
    }
    visit(render());
    return result;
  }
  function action(label) {
    const node = find(node => node.props.onPress && (node.props.accessibilityLabel === label || node.props.children === label));
    assert.ok(node, `Falta ${label}`);
    return node;
  }
  render();
  for (const effect of effects) { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); }
  effects = [];
  return {
    render, find, action,
    html: () => renderToStaticMarkup(render()),
    unmount: () => { for (const cleanup of cleanups) cleanup(); cleanups = []; },
    tick: async () => { const timer = timers.shift(); assert.ok(timer); now += timer.ms; timer.fn(); await flush(); },
  };
}

test('R9b distingue foto cargando, ausencia y conexión desconocida sin inventar datos', async () => {
  const h = setup();
  assert.match(h.html(), /Cargando foto/);
  assert.equal(h.action('Tomar foto').props.disabled, true);
  await flush();
  assert.match(h.html(), /Aún no hay una foto/);
  assert.match(h.html(), /Sin información de conexión/);
  assert.match(h.html(), /Sin zonas/);
  assert.doesNotMatch(h.html(), /Última foto ·|undefined|NaN/);
});

test('R9b conserva última foto, fecha y aviso sin conexión basado en heartbeat', async () => {
  const h = setup({ online: false, adapter: { fetchSnapshot: async () => ({ uri: 'test-photo', fingerprint: 'old', capturedAt: '2026-12-03T12:00:00Z' }) } });
  await flush();
  assert.match(h.html(), /Última foto ·/);
  assert.match(h.html(), /Sin conexión/);
  assert.ok(h.action('Tomar nueva foto'));
});

test('R9b sin selección no ofrece captura y sin estante no inventa zonas', async () => {
  let h = setup({ context: { device: null } });
  assert.match(h.html(), /Selecciona una cámara/);
  assert.doesNotMatch(h.html(), /Tomar foto|Preparar zona/);
  h = setup({ online: true, adapter: { getDeviceShelf: async () => null } });
  await flush();
  assert.match(h.html(), /Conectado/);
  assert.match(h.html(), /Entrada/);
  assert.doesNotMatch(h.html(), /Ocupación visual por zona|Sin conexión/);
  h.action('Asociar estante').props.onPress();
  assert.equal(routes.at(-1), 'shelf-zones');
});

test('R9b mantiene todos los destinos y selecciona la misma cámara', async () => {
  const h = setup(); await flush();
  for (const [label, route] of [
    ['Preparar zona', 'calibration'], ['Configurar zonas', 'shelf-zones'],
    ['Nombre de la cámara', 'edit-device'], ['Eliminar cámara', 'delete-device'],
  ]) {
    h.action(label).props.onPress();
    assert.equal(routes.at(-1), route);
    assert.equal(selected, context.device);
  }
  h.action('Volver a Equipos').props.onPress();
  assert.equal(routes.at(-1), 'registered-devices');
});

test('R9b captura una sola vez, ignora la foto repetida y espera una nueva', async () => {
  let current = { uri: 'old', fingerprint: 'old', capturedAt: '2026-12-03T12:00:00Z' };
  const h = setup({ adapter: { fetchSnapshot: async () => current } }); await flush();
  const click = h.action('Tomar nueva foto').props.onPress;
  const request = click(); await click(); await flush();
  assert.deepEqual(calls, ['capture']);
  assert.match(h.html(), /Preparando la foto/);
  assert.equal(h.action('Tomar nueva foto').props.loading, true);
  await h.tick();
  assert.match(h.html(), /Preparando la foto/);
  current = { uri: 'new', fingerprint: 'new', capturedAt: '2026-12-03T12:01:00Z' };
  await h.tick(); await request;
  assert.doesNotMatch(h.html(), /Preparando la foto/);
  assert.equal(h.find(node => node.type === rn.Image).props.source.uri, 'new');
});

test('R9b conserva errores de carga, captura, visualización y tiempo de espera', async () => {
  let h = setup({ adapter: { fetchSnapshot: async () => { throw { status: 500 }; } } }); await flush();
  assert.match(h.html(), /No pudimos cargar la última foto/);
  h = setup({ adapter: { requestSnapshot: async () => { throw new Error('interno'); } } }); await flush();
  await h.action('Tomar foto').props.onPress();
  assert.match(h.html(), /Verifica que esté encendida/);
  const photo = { uri: 'old', fingerprint: 'old', capturedAt: '2026-12-03T12:00:00Z' };
  h = setup({ adapter: { fetchSnapshot: async () => photo } }); await flush();
  h.find(node => node.type === rn.Image).props.onError();
  assert.match(h.html(), /No pudimos mostrar esta foto/);
  const request = h.action('Tomar nueva foto').props.onPress(); await flush();
  for (let i = 0; i < 16; i++) await h.tick();
  await request;
  assert.match(h.html(), /tardando más de lo normal/);
  assert.match(h.html(), /Foto sin actualizar/);
});

test('R9b no continúa buscando fotos tras salir de la cámara', async () => {
  let fetches = 0;
  const h = setup({ adapter: { fetchSnapshot: async () => { fetches++; throw { status: 404 }; } } }); await flush();
  const request = h.action('Tomar foto').props.onPress(); await flush();
  h.unmount(); await h.tick(); await request;
  assert.equal(fetches, 1);
});

test('R9b representa carga, error y lista de zonas inválida con actualización', async () => {
  let h = setup({ roiState: { loading: true } }); await flush();
  assert.match(h.html(), /Cargando zonas/);
  h = setup({ roiState: { error: 'interno' } }); await flush();
  assert.match(h.html(), /No pudimos cargar las zonas/);
  h.action('Reintentar').props.onPress(); assert.ok(calls.includes('reload'));
  h = setup({ roiState: { data: {} } }); await flush();
  assert.match(h.html(), /No pudimos mostrar las zonas/);
});

test('R9b conserva cero real, vigencia del servidor, cámara movida y actualización por zona', async () => {
  const reading = { occupancy_pct: 0, status: 'ok', age_seconds: 4, stale_after_seconds: 60, config_version: 3, calibration_version: 2 };
  const options = { online: true, roiState: { data: { rois: [{ id: 'r1', name: 'Agua', product_name: 'Botella' }] } }, telemetry: { reading } };
  let h = setup(options); await flush();
  assert.match(h.html(), /0 %/); assert.match(h.html(), /Lectura reciente/);
  h.action('Preparar Agua').props.onPress();
  assert.ok(calls.some(call => Array.isArray(call) && call[0] === 'zone' && call[1] === 'r1'));
  assert.equal(routes.at(-1), 'calibration');
  assert.doesNotMatch(h.html(), /Muestra cuánto|No cuenta unidades|Configuración 3|Calibración 2|Recibida por/);
  h = setup({ ...options, telemetry: { reading: { ...reading, status: 'stale' } } }); await flush();
  assert.match(h.html(), /0 %/); assert.match(h.html(), /Sin actualizar/);
  h = setup({ ...options, telemetry: { reading: { ...reading, cam_moved: true } } }); await flush();
  assert.match(h.html(), /Cámara movida/); assert.doesNotMatch(h.html(), /0 %/);
  h = setup({ ...options, telemetry: { reading: null } }); await flush();
  assert.match(h.html(), /Sin datos/); assert.doesNotMatch(h.html(), /0 %/);
  h = setup({ ...options, online: false }); await flush();
  assert.match(h.html(), /Sin conexión con la cámara/);
  const warning = h.find(node => Array.isArray(node.props.style) && node.props.style.some(style => style?.backgroundColor === '#FDF3D9'));
  assert.ok(warning, 'La desconexión debe tener contraste ámbar');
  h = setup({ ...options, telemetry: { error: 'No pudimos consultar esta zona.' } }); await flush();
  h.action('Actualizar ocupación de Agua').props.onPress();
  assert.ok(calls.includes('refresh'));
});
