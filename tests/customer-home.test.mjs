import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createAforoPoller } from '../src/utils/aforoPolling.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const sourceCache = new Map();
const flush = async () => { await new Promise(done => setImmediate(done)); };

const branch = (id, name, extra = {}) => ({
  id, name, address: 'Calle 1', business_category: 'Abarrotes',
  is_open: true, opening_time: '09:00', closing_time: '21:00', operating_days: [1, 2, 3, 4, 5, 6, 7],
  ...extra,
});
const reading = (extra = {}) => ({
  status: 'ok', occupancy: 12, occupancy_level: 'near', max_capacity_people: 20, age_seconds: 5, ...extra,
});

function harness(options = {}) {
  const slots = [], effects = [], queued = [], modules = new Map();
  const branchCalls = [], aforoCalls = [], routes = [];
  const timers = new Map(), listeners = new Set();
  let timerId = 0;
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(callback, deps) {
      const index = cursor++;
      if (!effects[index] || deps.some((value, i) => value !== effects[index].deps[i])) {
        queued.push(() => { effects[index]?.cleanup?.(); effects[index] = { deps, cleanup: callback() }; });
      }
    },
    useCallback(callback, deps) {
      const index = cursor++;
      if (!slots[index] || deps.some((value, i) => value !== slots[index].deps[i])) {
        slots[index] = { deps, callback };
      }
      return slots[index].callback;
    },
  };
  const wrap = ({ children }) => React.createElement('div', null, children);
  const reactNative = {
    AppState: {
      currentState: 'active',
      addEventListener: (_event, callback) => {
        listeners.add(callback);
        return { remove: () => listeners.delete(callback) };
      },
    },
    Keyboard: { dismiss: () => {} },
    StyleSheet: { create: value => value, hairlineWidth: 1 },
    View: wrap,
    ScrollView: wrap,
    Modal: ({ visible, children }) => visible ? React.createElement('section', null, children) : null,
    Image: ({ accessibilityLabel, source }) => React.createElement('img', { alt: accessibilityLabel, src: source }),
    Text: ({ children }) => React.createElement('span', null, children),
    ActivityIndicator: () => React.createElement('i', null, 'Cargando'),
    Pressable: ({ children, onPress, disabled, accessibilityLabel }) => React.createElement('button',
      { type: 'button', disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
  };
  const ClientBottomNav = ({ go, active }) => React.createElement('nav', { 'data-active': active },
    [['home', 'Inicio'], ['search', 'Buscar'], ['map', 'Mapa'], ['purchases', 'Compras'], ['profile', 'Perfil']]
      .map(([id, label]) => React.createElement('button', { key: id, 'aria-label': label, onClick: () => go(id) }, label)));
  const branchResponse = options.branches || { items: [branch('b-1', 'Tienda Centro')] };
  const aforoResponse = options.aforo || reading();
  const service = {
    getCustomerBranches: async (...args) => {
      branchCalls.push(args);
      return typeof branchResponse === 'function' ? branchResponse(...args) : branchResponse;
    },
    getCustomerHome: async (...args) => {
      aforoCalls.push(args);
      return typeof aforoResponse === 'function' ? aforoResponse(...args) : aforoResponse;
    },
  };
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename);
    modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return reactNative;
      if (id.endsWith('/utils/aforoPolling')) return {
        createAforoPoller: options => createAforoPoller({
          ...options,
          setTimer: (callback, ms) => { timers.set(++timerId, { callback, ms }); return timerId; },
          clearTimer: id => timers.delete(id),
        }),
      };
      if (id.endsWith('/context/CustomerInboxContext')) return { useCustomerInbox: () => ({
        unreadCount: null, loading: false, error: false, ...options.inbox,
      }) };
      if (id.endsWith('/components/account')) return { AccountRow: ({ label, detail, onPress }) =>
        React.createElement(reactNative.Pressable, { accessibilityLabel: label, onPress },
          React.createElement(reactNative.Text, null, label), React.createElement(reactNative.Text, null, detail)) };
      if (id.endsWith('/components/layout')) return { ClientBottomNav };
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => ({ accessToken: 'token-1' }) };
      if (id.endsWith('/services/branchSelectionService')) return {
        branchSelection: { read: async () => null, remember: () => {} },
      };
      if (id.endsWith('/services/customerService')) return service;
      if (id.endsWith('/theme/assets')) return { loginLogo: 'login_logo.png' };
      if (id.endsWith('/components/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
      if (id.endsWith('/ArrowUpRight') || id.endsWith('/NoReading') || id.endsWith('/ChevronDownIcon')) return { __esModule: true, default: () => null };
      if (!id.startsWith('.')) return require(id);
      let path = resolve(dirname(filename), id);
      if (!extname(path)) path += '.js';
      return load(path);
    };
    if (!sourceCache.has(filename)) sourceCache.set(filename, transformSync(readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false,
      plugins: [
        [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
        expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
      ],
    }).code);
    mod._compile(sourceCache.get(filename), filename);
    return mod.exports;
  }
  const Screen = load(resolve(root, 'screens/customer/CustomerHomeScreen.js')).default;
  function render() {
    cursor = 0;
    const tree = Screen({ go: route => routes.push(route) });
    queued.splice(0).forEach(effect => effect());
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
    const node = find(node => node.props.onPress && node.props.accessibilityLabel === label);
    assert.ok(node, `Falta acción ${label}`);
    return node;
  }
  return {
    branchCalls, aforoCalls, routes, render, find, action, timers,
    background(state) {
      reactNative.AppState.currentState = state;
      listeners.forEach(listener => listener(state));
    },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
    html: () => renderToStaticMarkup(render()),
    async loaded() { render(); await flush(); render(); await flush(); return render(); },
  };
}

test('Inicio del cliente conserva la barra de cinco destinos y el logotipo compartido', async () => {
  const h = harness();
  const element = await h.loaded();
  const html = renderToStaticMarkup(element);
  assert.match(html, /<img[^>]*alt="SelfIQ"[^>]*src="login_logo\.png"/);
  for (const label of ['Inicio', 'Buscar', 'Mapa', 'Compras', 'Perfil']) assert.match(html, new RegExp(label));
  assert.doesNotMatch(html, /Hola,|Bienvenido a SelfIQ|próximamente/i);
});

test('muestra sucursal real, horario sin conexión y aforo con cifra vigente', async () => {
  const h = harness();
  const html = renderToStaticMarkup(await h.loaded());
  assert.match(html, /Tienda Centro/);
  assert.match(html, /Abierta/);
  assert.match(html, /09:00 - 21:00/);
  assert.match(html, /Cerca del límite/);
  assert.match(html, /Afluencia alta/);
  assert.match(html, />12</);
  assert.match(html, /capacidad: 20/);
  assert.match(html, /Actualizado hace 5 s/);
  assert.doesNotMatch(html, /Online|Offline|Hola,/);
  assert.deepEqual(h.aforoCalls, [['token-1', 'b-1']]);
});

test('una lectura antigua no se muestra como valor principal', async () => {
  const h = harness({ aforo: reading({ status: 'stale', age_seconds: 30 }) });
  const html = renderToStaticMarkup(await h.loaded());
  assert.match(html, /Sin información reciente/);
  assert.match(html, /Lectura previa \(hace 30 s\)/);
  assert.doesNotMatch(html, />12</);
});

test('sin lectura no inventa cero ni muestra una cifra de ejemplo', async () => {
  const h = harness({ aforo: reading({ status: 'ok', occupancy: null, occupancy_level: null, age_seconds: null, max_capacity_people: null }) });
  const html = renderToStaticMarkup(await h.loaded());
  assert.match(html, /Sin información reciente/);
  assert.doesNotMatch(html, />0</);
});

test('el error de aforo se separa de una tienda vacía y permite reintentar', async () => {
  let failures = 0;
  const h = harness({ aforo: () => { failures++; if (failures === 1) throw new Error('HTTP 500 privado'); return reading(); } });
  let html = renderToStaticMarkup(await h.loaded());
  assert.match(html, /No pudimos consultar el aforo de esta tienda/);
  assert.doesNotMatch(html, /HTTP 500 privado|Cerca del límite/);
  await h.action('Reintentar aforo').props.onPress();
  await flush(); h.render(); await flush();
  html = renderToStaticMarkup(h.render());
  assert.match(html, /Cerca del límite/);
  assert.equal(h.aforoCalls.length, 2);
});

test('cambiar de tienda vuelve a consultar y usa la selección elegida', async () => {
  const h = harness({ branches: { items: [branch('b-1', 'Tienda Centro'), branch('b-2', 'Tienda Sur', { is_open: false, opening_time: null, closing_time: null })] } });
  await h.loaded();
  await h.action('Cambiar de tienda').props.onPress();
  h.render(); await flush();
  assert.match(renderToStaticMarkup(h.render()), /Tienda Sur/);
  assert.equal(h.branchCalls.length, 2);
  await h.action('Tienda Sur').props.onPress();
  h.render(); await flush();
  assert.deepEqual(h.aforoCalls, [['token-1', 'b-1'], ['token-1', 'b-2']]);
  const html = renderToStaticMarkup(h.render());
  assert.match(html, /Tienda Sur/);
  assert.match(html, /Cerrada/);
  assert.doesNotMatch(html, /Offline/);
});

test('los accesos rápidos y la barra conservan sus rutas', async () => {
  const h = harness();
  await h.loaded();
  await h.action('Buscar productos').props.onPress();
  await h.action('Estantes y ubicaciones').props.onPress();
  assert.deepEqual(h.routes, ['search', 'map']);
});

test('B3 Inicio muestra contador real de Mis avisos y conserva un acceso contextual', async () => {
  const h = harness({ inbox: { unreadCount: 3 } });
  await h.loaded();
  assert.match(h.html(), /3 sin leer/);
  await h.action('Mis avisos').props.onPress();
  assert.deepEqual(h.routes, ['notifications']);
});

test('B3 error o consulta pendiente no se presenta como cero avisos', async () => {
  for (const inbox of [{ unreadCount: null, loading: true }, { unreadCount: 0, error: true }]) {
    const h = harness({ inbox }); await h.loaded();
    assert.doesNotMatch(h.html(), /No tienes avisos sin leer|0 sin leer/);
  }
});

test('aforo del cliente se refresca cada 5 s, pausa en segundo plano y limpia al salir', async () => {
  const h = harness({ aforo: () => reading({ occupancy: h.aforoCalls.length }) });
  await h.loaded();
  assert.equal(h.aforoCalls.length, 1);
  const timer = [...h.timers.values()][0];
  assert.equal(timer.ms, 5000);
  h.timers.clear();
  timer.callback(); await flush();
  assert.equal(h.aforoCalls.length, 2);
  assert.match(h.html(), />2</);
  h.background('background');
  assert.equal(h.timers.size, 0);
  h.background('active'); await flush();
  assert.equal(h.aforoCalls.length, 3);
  h.unmount();
  assert.equal(h.timers.size, 0);
});

test('respuesta tardía de otra tienda o tras desmontaje no sustituye el aforo', async () => {
  let resolveOld;
  const h = harness({
    branches: { items: [branch('b-1', 'Tienda Centro'), branch('b-2', 'Tienda Sur')] },
    aforo: (_token, id) => id === 'b-1'
      ? new Promise(resolve => { resolveOld = resolve; })
      : reading({ occupancy: 2 }),
  });
  await h.loaded();
  await h.action('Cambiar de tienda').props.onPress();
  h.render(); await flush();
  await h.action('Tienda Sur').props.onPress();
  h.render(); await flush();
  resolveOld(reading({ occupancy: 99 })); await flush();
  assert.match(h.html(), />2</);
  assert.doesNotMatch(h.html(), />99</);
  h.unmount();
});
