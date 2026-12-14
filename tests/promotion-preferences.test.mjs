import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { validPromotionPreference } from '../src/services/promotionPreferenceService.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const cache = new Map();
const flush = () => new Promise(done => setImmediate(done));
const stamp = '2026-12-07T15:00:00.123456+00:00';
const value = (enabled = false, branchId = 'b1') => ({ branch_id: branchId, promotions_opt_in: enabled, updated_at: enabled ? stamp : null });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function harness(options = {}) {
  const slots = [], effects = [], queued = [], modules = new Map(), calls = [], dirty = [], busy = [], alerts = [], routes = [];
  let cursor = 0, disposed = false, lateWrites = 0;
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], next => { if (disposed) lateWrites++; slots[i] = typeof next === 'function' ? next(slots[i]) : next; }];
    },
    useRef(initial) {
      const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i];
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!effects[i] || deps.some((v, n) => v !== effects[i].deps[n])) {
        queued.push(() => { effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: callback() }; });
      }
    },
    useCallback(callback) { cursor++; return callback; },
  };
  const wrap = ({ children }) => React.createElement('div', null, children);
  const native = {
    StyleSheet: { create: v => v, hairlineWidth: 1 }, View: wrap, ScrollView: wrap,
    Text: ({ children }) => React.createElement('span', null, children),
    ActivityIndicator: () => null, Switch: () => null,
    Pressable: ({ children, disabled, accessibilityLabel, onPress }) =>
      React.createElement('button', { disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
    Alert: { alert: (...args) => alerts.push(args) },
  };
  const branchState = {
    branchId: 'b1', branches: [{ id: 'b1', name: 'Centro' }, { id: 'b2', name: 'Sur' }],
    loadingBranches: false, branchError: '',
    selectBranch: id => { calls.push(['select', id]); branchState.branchId = id; return true; },
    reloadBranches: () => { branchState.loadingBranches = true; },
    ...options.branches,
  };
  const Selector = () => null;
  const mockService = {
    validPromotionPreference,
    getPromotionPreference: async (...args) => { calls.push(['get', ...args]); return options.get ? options.get(...args) : value(); },
    savePromotionPreference: async (...args) => { calls.push(['save', ...args]); return options.save ? options.save(...args) : { ...value(args[2], args[1]), updated_at: stamp }; },
  };
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename); modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return native;
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => ({ user: { id: 'customer' }, accessToken: 'token' }) };
      if (id.endsWith('/services/promotionPreferenceService')) return mockService;
      if (id.endsWith('/utils/useCustomerBranches')) return { useCustomerBranches: () => branchState };
      if (id.endsWith('/components/BranchSelector')) return { __esModule: true, default: Selector };
      if (id.endsWith('/components/layout') || id === './layout') return { ClientBottomNav: () => null, BottomNav: () => assert.fail('No debe usar navegación del personal') };
      if (id.endsWith('/components/account')) return {
        AccountPage: ({ children, ...props }) => React.createElement('section', props, children),
        AccountSection: ({ title, children }) => React.createElement('section', null, title, children),
      };
      if (id.endsWith('/DetailsIcon') || id === './DetailsIcon') return { __esModule: true, default: () => null };
      if (!id.startsWith('.')) return require(id);
      let path = resolve(dirname(filename), id); if (!extname(path)) path += '.js';
      return load(path);
    };
    if (!cache.has(filename)) cache.set(filename, transformSync(readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false,
      plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
    }).code);
    mod._compile(cache.get(filename), filename);
    return mod.exports;
  }
  const screen = load(resolve(root, 'screens/customer/CustomerPromotionPreferencesScreen.js'));
  const props = { branchId: 'b1', accessToken: 'token', onDirty: v => dirty.push(v), onBusy: v => busy.push(v), disabled: false };
  function render() {
    cursor = 0;
    const tree = options.workspace
      ? screen.PromotionPreferencesWorkspace({ go: route => routes.push(route), back: () => routes.push('back'), accessToken: 'token' })
      : screen.BranchPromotionPreference(props);
    queued.splice(0).forEach(effect => effect());
    return tree;
  }
  function find(predicate, node = render()) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (options.workspace && node.type === screen.BranchPromotionPreference) return null;
    if (typeof node.type === 'function') return find(predicate, node.type(node.props));
    for (const child of React.Children.toArray(node.props.children)) {
      const found = find(predicate, child); if (found) return found;
    }
    return null;
  }
  return {
    calls, dirty, busy, alerts, routes, props, branchState, render, find,
    get lateWrites() { return lateWrites; },
    html: () => renderToStaticMarkup(render()),
    async settle() { for (let i = 0; i < 4; i++) { render(); await flush(); } },
    toggle: () => find(node => node.props.label === 'Recibir promociones de esta tienda').props,
    action(label) {
      const node = find(node => node.props.onPress && node.props.children === label);
      assert.ok(node, `Falta acción ${label}`); return node.props;
    },
    form: () => find(node => node.type === screen.BranchPromotionPreference).props,
    selector: () => find(node => node.type === Selector).props,
    cleanup() { effects.forEach(effect => effect?.cleanup?.()); disposed = true; },
  };
}

test('B2 selector y formulario tienen claves distintas y estables para la misma tienda', () => {
  const h = harness({ workspace: true });
  const keys = () => React.Children.toArray(h.render().props.children).map(child => child.key);
  const initial = keys();
  assert.equal(new Set(initial).size, initial.length, 'Los hijos de Cuenta no deben compartir la clave de sucursal');
  h.selector().reloadBranches();
  const reloading = keys();
  assert.equal(new Set(reloading).size, reloading.length);
  for (const key of initial.filter(key => key.includes('b1'))) assert.ok(reloading.includes(key), 'Actualizar tiendas no debe remontar la preferencia');
  h.branchState.loadingBranches = false;
  h.selector().selectBranch('b2');
  const changed = keys();
  assert.equal(new Set(changed).size, changed.length);
  assert.ok(changed.some(key => key.includes('b2')));
  assert.ok(changed.every(key => !key.includes('b1')));
  h.cleanup();
});

test('B2 no muestra consentimiento desactivado mientras la consulta está pendiente o falla', async t => {
  const pending = deferred();
  const h = harness({ get: () => pending.promise }); t.after(h.cleanup);
  await h.settle(); assert.equal(h.find(node => node.props.label === 'Recibir promociones de esta tienda'), null);
  pending.resolve({ error: 'invalid' }); await h.settle();
  assert.match(h.html(), /No pudimos cargar tus preferencias/);
  assert.equal(h.find(node => node.props.label === 'Recibir promociones de esta tienda'), null);
});

test('B2 inicia sin consentimiento y solo guarda después de una elección expresa', async t => {
  const h = harness(); t.after(h.cleanup); await h.settle();
  assert.equal(h.toggle().value, false);
  assert.equal(h.action('Guardar preferencias').disabled, true);
  assert.equal(h.calls.filter(c => c[0] === 'save').length, 0);
  h.toggle().onChange(true);
  assert.equal(h.action('Guardar preferencias').disabled, false);
  await h.action('Guardar preferencias').onPress();
  assert.deepEqual(h.calls.find(c => c[0] === 'save'), ['save', 'token', 'b1', true, null]);
  assert.equal(h.dirty.at(-1), false);
  assert.match(h.html(), /Preferencias guardadas para esta tienda/);
});

test('B2 desactivar conserva timestamp completo y no modifica favoritos', async t => {
  const h = harness({ get: () => value(true) }); t.after(h.cleanup); await h.settle();
  h.toggle().onChange(false); await h.action('Guardar preferencias').onPress();
  assert.deepEqual(h.calls.find(c => c[0] === 'save'), ['save', 'token', 'b1', false, stamp]);
  assert.equal(h.toggle().value, false);
  assert.match(h.html(), /No cambia tus favoritos/);
});

test('B2 fallo de guardado conserva elección, no muestra éxito y permite reintento', async t => {
  let fails = true;
  const h = harness({ save: () => { if (fails) throw new Error('HTTP secreto'); return { ...value(true), updated_at: stamp }; } });
  t.after(h.cleanup); await h.settle(); h.toggle().onChange(true);
  await h.action('Guardar preferencias').onPress();
  assert.equal(h.toggle().value, true);
  assert.match(h.html(), /No pudimos confirmar el cambio/);
  assert.doesNotMatch(h.html(), /HTTP secreto|Preferencias guardadas/);
  fails = false; await h.action('Guardar preferencias').onPress();
  assert.match(h.html(), /Preferencias guardadas/);
});

test('B2 conflicto requiere volver a consultar sin sobrescribir otra sesión', async t => {
  const h = harness({ save: () => { throw Object.assign(new Error('changed'), { status: 409 }); } });
  t.after(h.cleanup); await h.settle(); h.toggle().onChange(true);
  await h.action('Guardar preferencias').onPress();
  assert.equal(h.action('Guardar preferencias').disabled, true);
  assert.match(h.html(), /La preferencia cambió en otra sesión/);
  h.action('Volver a consultar').onPress(); await h.settle();
  assert.equal(h.toggle().value, false);
  assert.equal(h.dirty.at(-1), false);
});

test('B2 descartar cambios no envía consentimiento', async t => {
  const h = harness(); t.after(h.cleanup); await h.settle();
  h.toggle().onChange(true); h.action('Descartar cambios').onPress();
  assert.equal(h.toggle().value, false);
  assert.equal(h.dirty.at(-1), false);
  assert.equal(h.calls.filter(c => c[0] === 'save').length, 0);
});

test('B2 doble guardado se bloquea e ignora respuestas después de desmontar', async () => {
  const pending = deferred();
  const h = harness({ save: () => pending.promise }); await h.settle(); h.toggle().onChange(true);
  const action = h.action('Guardar preferencias');
  const first = action.onPress(); action.onPress();
  assert.equal(h.calls.filter(c => c[0] === 'save').length, 1);
  h.cleanup(); pending.resolve(value(true)); await first;
  assert.equal(h.lateWrites, 0);
});

test('B2 una respuesta de otra sucursal o sin confirmación válida no se presenta como éxito', async t => {
  const h = harness({ save: () => value(true, 'b2') }); t.after(h.cleanup); await h.settle();
  h.toggle().onChange(true); await h.action('Guardar preferencias').onPress();
  assert.match(h.html(), /No pudimos confirmar el cambio/);
  assert.doesNotMatch(h.html(), /Preferencias guardadas/);
});

test('B2 guardar bloquea navegación y selector; salir con borrador pide confirmación', () => {
  const h = harness({ workspace: true });
  h.form().onDirty(true);
  h.selector().selectBranch('b2');
  assert.equal(h.branchState.branchId, 'b1');
  assert.equal(h.alerts.length, 1);
  h.alerts[0][2].find(button => button.text === 'Salir sin guardar').onPress();
  assert.equal(h.branchState.branchId, 'b2');
  h.form().onBusy(true);
  h.render().props.onBack();
  assert.deepEqual(h.routes, []);
  assert.equal(h.selector().disabled, true);
});

test('B2 refrescar sucursales conserva el formulario montado y no descarta cambios', () => {
  const h = harness({ workspace: true });
  h.form().onDirty(true);
  h.selector().reloadBranches();
  assert.equal(h.form().branchId, 'b1');
  assert.equal(h.form().disabled, true);
  h.render().props.onBack();
  assert.equal(h.alerts.length, 1);
});

test('B2 sin tiendas o con fallo de tiendas no monta preferencias ajenas', () => {
  for (const branches of [
    { branchId: null, branches: [], loadingBranches: false, branchError: '' },
    { branchId: null, branches: [], loadingBranches: false, branchError: 'error' },
  ]) {
    const h = harness({ workspace: true, branches });
    assert.equal(h.find(node => node.props.branchId === 'b1'), null);
    h.cleanup();
  }
});
