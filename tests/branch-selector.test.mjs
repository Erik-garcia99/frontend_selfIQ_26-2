import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { branchOpeningStatus } from '../src/utils/branchStatus.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const source = name => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
const flush = () => new Promise(done => setImmediate(done));
const branch = (id, name, extra = {}) => ({ id, name, is_open: true, is_online: false, ...extra });
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

function load(name, mocks) {
  const filename = fileURLToPath(new URL(`../src/${name}`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => id in mocks ? mocks[id] : require(id);
  mod._compile(transformSync(source(name), {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code, filename);
  return mod.exports;
}

function selectorHarness(overrides = {}) {
  let open = false;
  const selected = [], refreshes = [];
  const props = {
    branchId: 'a', branches: [branch('a', 'Centro'), branch('b', 'Sur', { is_open: false })],
    selectBranch: id => { selected.push(id); }, reloadBranches: () => refreshes.push(true), ...overrides,
  };
  const Selector = load('components/BranchSelector.js', {
    react: { ...React, useState: () => [open, value => { open = value; }] },
    'react-native': { Keyboard: { dismiss: () => {} }, Modal: 'Modal', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View' },
    '../theme/branchSwitcher': { branchSwitcherStyles: {} }, '../theme/home': { homeStyles: {} },
    '../utils/branchStatus': { branchOpeningStatus },
    './ChevronDownIcon': { __esModule: true, default: () => null },
  }).default;
  const render = () => Selector(props);
  function find(predicate, node = render()) {
    if (!React.isValidElement(node) || (node.type === 'Modal' && !node.props.visible)) return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props.children)) {
      const result = find(predicate, child); if (result) return result;
    }
    return null;
  }
  const text = (node = render()) => {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node !== 'object') return String(node);
    if (node.type === 'Modal' && !node.props.visible) return '';
    return React.Children.toArray(node.props?.children).map(text).join(' ');
  };
  return {
    props, selected, refreshes, render, find, text,
    action(label) {
      const node = find(node => node.props.accessibilityLabel === label);
      assert.ok(node, `Falta ${label}`); return node.props;
    },
  };
}

test('selector común abre, vuelve a consultar, identifica selección y cambia por nombre', () => {
  const h = selectorHarness();
  assert.equal(h.action('Cambiar de tienda').accessibilityState.expanded, false);
  h.action('Cambiar de tienda').onPress();
  assert.equal(h.refreshes.length, 1);
  assert.equal(h.action('Cambiar de tienda').accessibilityState.expanded, true);
  assert.equal(h.action('Centro').accessibilityState.selected, true);
  assert.match(h.text(), /Abierta/); // Conexión del equipo no determina horario.
  assert.match(h.text(), /Cerrada/);
  h.action('Sur').onPress();
  assert.deepEqual(h.selected, ['b']);
  assert.equal(h.action('Cambiar de tienda').accessibilityState.expanded, false);
});

test('carga o fallo bloquean opciones antiguas y no afirman apertura normal', () => {
  for (const queryState of [{ loadingBranches: true }, { branchError: 'HTTP 500 privado' }]) {
    const h = selectorHarness(queryState);
    h.action('Cambiar de tienda').onPress();
    assert.equal(h.action('Sur').disabled, true);
    h.action('Sur').onPress();
    assert.deepEqual(h.selected, []);
    assert.doesNotMatch(h.text(), /Abierta|Cerrada|HTTP 500/);
    if (queryState.branchError) {
      h.action('Reintentar sucursales').onPress();
      assert.equal(h.refreshes.length, 2);
    }
  }
});

test('selector vacío no inventa tienda y las opciones viven en una lista desplazable', () => {
  const h = selectorHarness({ branches: [], branchId: null });
  h.action('Cambiar de tienda').onPress();
  assert.match(h.text(), /Sin sucursal/);
  assert.match(h.text(), /No hay sucursales disponibles/);
  assert.ok(h.find(node => node.type === 'ScrollView'));
});

test('cerrar con botón, fondo o Atrás no selecciona; tocar el menú no lo cierra', () => {
  const h = selectorHarness();
  h.action('Cambiar de tienda').onPress();
  let stopped = false;
  const menu = h.find(node => node.props.accessibilityViewIsModal);
  menu.props.onPress({ stopPropagation: () => { stopped = true; } });
  assert.equal(stopped, true);
  assert.equal(h.action('Cambiar de tienda').accessibilityState.expanded, true);
  h.action('Cerrar lista de tiendas').onPress();
  h.action('Cambiar de tienda').onPress();
  h.find(node => node.type === 'Modal').props.onRequestClose();
  assert.equal(h.action('Cambiar de tienda').accessibilityState.expanded, false);
  h.action('Cambiar de tienda').onPress();
  h.find(node => node.type === 'Pressable' && node.props.accessible === false).props.onPress();
  assert.deepEqual(h.selected, []);
  assert.equal(h.action('Cambiar de tienda').accessibilityState.expanded, false);
});

test('una selección rechazada por el adaptador no cierra el menú', () => {
  const h = selectorHarness({ selectBranch: () => false });
  h.action('Cambiar de tienda').onPress(); h.action('Sur').onPress();
  assert.equal(h.action('Cambiar de tienda').accessibilityState.expanded, true);
});

test('personal conecta exactamente su estado al mismo selector sin consultar servicios del cliente', () => {
  const shared = () => null;
  const state = {
    branches: [branch('autorizada', 'Mi sucursal')], branchId: 'autorizada',
    loadingBranches: false, branchError: '', selectBranch: () => {}, reloadBranches: () => {},
  };
  const Staff = load('components/BranchSwitcher.js', {
    '../context/DeviceContext': { useDevices: () => state },
    './BranchSelector': { __esModule: true, default: shared },
  }).default;
  const tree = Staff({ appearance: 'home' });
  assert.equal(tree.type, shared);
  for (const [key, value] of Object.entries(state)) assert.equal(tree.props[key], value);
  assert.equal(tree.props.appearance, 'home');
  assert.doesNotMatch(source('components/BranchSelector.js'), /from ['"][^'"]*(?:DeviceContext|AuthContext|Service)/);
});

test('Inicio, Buscar y Mapa del cliente reutilizan selector y consultas comunes, no listas paralelas', () => {
  for (const screen of ['CustomerHomeScreen', 'CustomerSearchScreen', 'CustomerMapScreen']) {
    const code = source(`screens/customer/${screen}.js`);
    assert.match(code, /<BranchSelector appearance="home"/);
    assert.match(code, /useCustomerBranches\(accessToken, params\?\.branchId(?:\)|,)/);
    assert.doesNotMatch(code, /branches\.map|setSelectingBranch|setBranchSheet|getCustomerBranches/);
  }
});

function branchesHarness(service, initialBranchId = null, selection = { read: async () => null, remember: () => {} }) {
  const slots = [], effects = [], pending = [], calls = [];
  let cursor = 0, token = 'sesion-1';
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!effects[i] || deps.some((value, j) => value !== effects[i].deps[j])) pending.push(() => {
        effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: callback() };
      });
    },
  };
  const { useCustomerBranches } = load('utils/useCustomerBranches.js', {
    react: hooks,
    '../context/AuthContext': { useAuth: () => ({ user: { id: 'cliente', organization_id: 'org' } }) },
    '../services/branchSelectionService': { branchSelection: selection },
    '../services/customerService': { getCustomerBranches: async (...args) => {
      calls.push(args); return service(...args);
    } },
  });
  function BranchesProbe() {
    cursor = 0;
    const state = useCustomerBranches(token, initialBranchId);
    pending.splice(0).forEach(effect => effect());
    return state;
  }
  return {
    calls, render: BranchesProbe, setToken: value => { token = value; },
    async settle() { for (let i = 0; i < 3; i++) { BranchesProbe(); await flush(); } return BranchesProbe(); },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

test('consulta cliente recorre páginas de cinco y respeta sucursal autorizada fuera de la primera', async t => {
  const h = branchesHarness((_token, { page }) => ({
    items: page === 1 ? [branch('a', 'Centro')] : [branch('b', 'Sur')], total_pages: 2,
  }), 'b');
  t.after(h.unmount);
  const state = await h.settle();
  assert.equal(state.branchId, 'b');
  assert.equal(state.branches.length, 2);
  assert.deepEqual(h.calls.map(([, options]) => options), [{ page: 1, pageSize: 5 }, { page: 2, pageSize: 5 }]);
  assert.equal(state.selectBranch('no-autorizada'), false);
  assert.equal(h.render().branchId, 'b');
});

test('sucursal inicial no autorizada se sustituye por una realmente consultada', async t => {
  const h = branchesHarness(() => ({ items: [branch('a', 'Centro')], total_pages: 1 }), 'otra-organizacion');
  t.after(h.unmount);
  assert.equal(h.render().branchId, null);
  assert.equal((await h.settle()).branchId, 'a');
});

test('elección del cliente persiste al cambiar pantalla, incluso con parámetros antiguos', async t => {
  let saved = null;
  const selection = { read: async () => saved, remember: (_user, id) => { saved = id; } };
  const service = () => ({ items: [branch('a', 'Antigua'), branch('b', 'Nueva')], total_pages: 1 });
  const home = branchesHarness(service, null, selection);
  t.after(home.unmount);
  assert.equal((await home.settle()).branchId, 'a');
  assert.equal(home.render().selectBranch('b'), true);
  const nextScreen = branchesHarness(service, 'a', selection);
  t.after(nextScreen.unmount);
  assert.equal((await nextScreen.settle()).branchId, 'b');
});

test('una elección guardada eliminada o sin acceso vuelve a la primera disponible', async t => {
  const h = branchesHarness(() => ({ items: [branch('a', 'Antigua')], total_pages: 1 }), null,
    { read: async () => 'sin-acceso', remember: () => {} });
  t.after(h.unmount);
  assert.equal((await h.settle()).branchId, 'a');
});

test('preferencia local separa cuentas y organizaciones y sobrevive a un reinicio', async () => {
  const disk = new Map();
  const storage = {
    getItemAsync: async key => disk.get(key) || null,
    setItemAsync: async (key, value) => { disk.set(key, value); },
  };
  const { createBranchSelectionStore } = load('services/branchSelectionService.js', { 'expo-secure-store': storage });
  const user = { id: 'uno', organization_id: 'org' };
  const first = createBranchSelectionStore(storage);
  await first.remember(user, 'elegida');
  const restarted = createBranchSelectionStore(storage);
  assert.equal(await restarted.read(user), 'elegida');
  assert.equal(await restarted.read({ ...user, id: 'dos' }), null);
  assert.equal(await restarted.read({ ...user, organization_id: 'otra' }), null);
  assert.equal(await restarted.read(null), null);
});

test('lecturas lentas y escrituras rápidas no deshacen la última elección', async () => {
  const reading = deferred(), writing = deferred(), writes = [];
  const storage = {
    getItemAsync: () => reading.promise,
    setItemAsync: async (_key, id) => { writes.push(id); if (id === 'b') await writing.promise; },
  };
  const { createBranchSelectionStore } = load('services/branchSelectionService.js', { 'expo-secure-store': storage });
  const store = createBranchSelectionStore(storage), user = { id: 'uno', organization_id: 'org' };
  const pendingRead = store.read(user);
  const b = store.remember(user, 'b'), c = store.remember(user, 'c');
  reading.resolve('antigua');
  assert.equal(await pendingRead, 'c');
  await flush();
  assert.deepEqual(writes, ['b']);
  writing.resolve();
  await Promise.all([b, c]);
  assert.deepEqual(writes, ['b', 'c']);
});

test('fallo del almacenamiento conserva la selección durante la ejecución', async () => {
  const storage = {
    getItemAsync: async () => { throw new Error('No disponible'); },
    setItemAsync: async () => { throw new Error('No disponible'); },
  };
  const { createBranchSelectionStore } = load('services/branchSelectionService.js', { 'expo-secure-store': storage });
  const store = createBranchSelectionStore(storage), user = { id: 'uno', organization_id: 'org' };
  assert.equal(await store.read(user), null);
  await store.remember(user, 'b');
  assert.equal(await store.read(user), 'b');
});

function staffBranchesHarness(selection) {
  const slots = [], effects = [], pending = [];
  let cursor = 0;
  const user = { id: 'personal', organization_id: 'org', branch_id: 'b' };
  const hooks = {
    ...React,
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
    },
    useCallback(callback) { return callback; },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!effects[i] || deps.some((value, j) => value !== effects[i].deps[j])) pending.push(() => {
        effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: callback() };
      });
    },
  };
  const { DeviceProvider } = load('context/DeviceContext.js', {
    react: hooks,
    './AuthContext': { useAuth: () => ({ user, accessToken: 'token' }) },
    '../services/telemetryService': { getTelemetryBranches: async () => [branch('a', 'Antigua'), branch('b', 'Nueva')] },
    '../services/deviceService': { deviceRequest: async () => {} },
    '../services/branchSelectionService': { branchSelection: selection },
  });
  const render = () => {
    cursor = 0;
    const state = DeviceProvider({ children: null }).props.value;
    pending.splice(0).forEach(effect => effect());
    return state;
  };
  return {
    render,
    async settle() { for (let i = 0; i < 3; i++) { render(); await flush(); } return render(); },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

test('personal usa la primera creada sin elección y recupera su selección al iniciar sesión otra vez', async t => {
  let saved = null;
  const selection = { read: async () => saved, remember: (_user, id) => { saved = id; } };
  const first = staffBranchesHarness(selection);
  t.after(first.unmount);
  assert.equal((await first.settle()).branchId, 'a');
  first.render().selectBranch('b');
  assert.equal(first.render().branchId, 'b');
  const loginAgain = staffBranchesHarness(selection);
  t.after(loginAgain.unmount);
  assert.equal((await loginAgain.settle()).branchId, 'b');
  loginAgain.render().selectBranch('sin-acceso');
  assert.equal(saved, 'b');
});

test('fallo y reintento cliente distinguen error de vacío y conservan la selección válida', async t => {
  let fails = true;
  const h = branchesHarness(() => {
    if (fails) throw new Error('HTTP 500 privado');
    return { items: [branch('a', 'Centro')], total_pages: 1 };
  });
  t.after(h.unmount);
  let state = await h.settle();
  assert.match(state.branchError, /No pudimos cargar las tiendas/);
  assert.equal(state.selectBranch('a'), false);
  fails = false; state.reloadBranches();
  state = await h.settle();
  assert.equal(state.branchId, 'a');
  assert.equal(state.branchError, '');
  state.reloadBranches();
  assert.equal(h.render().loadingBranches, true);
  assert.equal(h.render().selectBranch('a'), false);
  await h.settle();
  assert.equal(h.render().branchId, 'a');
});

test('cambiar sesión descarta sucursales y respuestas de la cuenta anterior incluso si falla la nueva', async t => {
  const old = deferred();
  const h = branchesHarness(token => {
    if (token === 'sesion-1') return old.promise;
    throw new Error('HTTP privado');
  });
  t.after(h.unmount);
  h.render(); h.setToken('sesion-2');
  assert.deepEqual(h.render().branches, []);
  await h.settle();
  old.resolve({ items: [branch('privada', 'Tienda anterior')], total_pages: 1 });
  const state = await h.settle();
  assert.deepEqual(state.branches, []);
  assert.equal(state.branchId, null);
  assert.ok(state.branchError);
});

test('selector mantiene controles de 48 dp y menú acotado sin truncar nombres', () => {
  const { branchSwitcherStyles: styles } = load('theme/branchSwitcher.js', {
    'react-native': { StyleSheet: { create: value => value } }, './colors': { colors: {} },
  });
  assert.ok(styles.trigger.minHeight >= 48);
  assert.ok(styles.option.minHeight >= 48);
  assert.ok(styles.control.minHeight >= 48);
  assert.equal(styles.options.flexShrink, 1);
  assert.equal(styles.menu.maxHeight, '100%');
  assert.doesNotMatch(source('components/BranchSelector.js'), /numberOfLines/);
});
