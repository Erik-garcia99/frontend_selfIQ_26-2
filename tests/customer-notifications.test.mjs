import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createCustomerNotificationPoller } from '../src/utils/customerNotificationPoller.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const cache = new Map();
const flush = () => new Promise(done => setImmediate(done));
const stamp = '2026-12-07T18:00:00Z';
const note = (extra = {}) => ({
  id: 'n1', branch_id: 'b2', branch_name: 'Sur', product_id: 'p1', product_name: 'Café',
  kind_label: 'Descuento', message: 'Condiciones recibidas', conditions: { promotion_price: 12.5 },
  timezone: 'America/Tijuana', starts_at: stamp, ends_at: '2026-12-08T18:00:00Z',
  delivered_at: stamp, read_at: null, status: 'unread', promotion_state: 'current', ...extra,
});
const page = (extra = {}) => ({ items: [note()], page: 1, page_size: 5, total: 1, total_pages: 1, unread_count: 1, ...extra });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function harness(options = {}) {
  const slots = [], effects = [], queued = [], modules = new Map(), calls = [], routes = [], timers = new Map(), listeners = new Set();
  let cursor = 0, token = 't1', disposed = false, lateWrites = 0, timerId = 0;
  const hooks = {
    useState(initial) {
      const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => { if (disposed) lateWrites++; slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useRef(initial) {
      const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i];
    },
    useCallback(fn, deps) {
      const i = cursor++;
      if (!slots[i] || deps.some((v, n) => v !== slots[i].deps[n])) slots[i] = { fn, deps };
      return slots[i].fn;
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!effects[i] || deps.some((v, n) => v !== effects[i].deps[n])) queued.push(() => {
        effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: callback() };
      });
    },
  };
  const wrap = ({ children }) => React.createElement('div', null, children);
  const native = {
    StyleSheet: { create: v => v, hairlineWidth: 1 }, Text: ({ children }) => React.createElement('span', null, children),
    View: wrap, ActivityIndicator: () => null,
    Pressable: ({ children, disabled, accessibilityLabel, onPress }) =>
      React.createElement('button', { disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
    AppState: {
      currentState: 'active',
      addEventListener: (_event, callback) => { listeners.add(callback); return { remove: () => listeners.delete(callback) }; },
    },
  };
  const inbox = { revision: 0, loading: false, unreadCount: 1, error: false,
    refresh: () => calls.push(['refresh']), ...options.inbox };
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename); modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return native;
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => ({ user: { id: 'customer' }, accessToken: token }) };
      if (id.endsWith('/context/CustomerInboxContext')) return { useCustomerInbox: () => inbox };
      if (id.endsWith('/services/notificationService')) return {
        getNotifications: async (...args) => { calls.push(['get', ...args]); return options.get ? options.get(...args) : page(); },
        markNotificationRead: async (...args) => { calls.push(['read', ...args]); return options.read ? options.read(...args) : { id: args[1], status: 'read', read_at: stamp }; },
      };
      if (id.endsWith('/utils/customerNotificationPoller')) return {
        createCustomerNotificationPoller: config => createCustomerNotificationPoller({
          ...config, setTimer: (callback, ms) => { timers.set(++timerId, { callback, ms }); return timerId; },
          clearTimer: id => timers.delete(id),
        }),
      };
      if (id.endsWith('/components/account')) return {
        AccountPage: wrap, AccountSection: ({ title, children }) => React.createElement('section', null, title, children),
        AccountRow: ({ label, detail, onPress }) => React.createElement(native.Pressable,
          { accessibilityLabel: label, onPress }, label, detail),
      };
      if (id.endsWith('/components/layout')) return { ClientBottomNav: () => null };
      if (id.endsWith('/DetailsIcon') || id === './DetailsIcon') return { __esModule: true, default: () => null };
      if (id.endsWith('/ProductsUI')) return { ProductsPager: ({ page, totalPages, onPrevious, onNext }) =>
        totalPages > 1 ? React.createElement('div', null,
          React.createElement(native.Pressable, { accessibilityLabel: 'Anterior', disabled: page <= 1, onPress: onPrevious }, 'Anterior'),
          `Página ${page} de ${totalPages}`,
          React.createElement(native.Pressable, { accessibilityLabel: 'Siguiente', disabled: page >= totalPages, onPress: onNext }, 'Siguiente')) : null };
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
  const Component = options.provider ? load(resolve(root, 'context/CustomerInboxContext.js')).CustomerInboxProvider
    : options.link ? load(resolve(root, 'screens/customer/CustomerInboxLink.js')).default
      : load(resolve(root, 'screens/customer/CustomerNotificationsScreen.js')).CustomerNotificationsWorkspace;
  function render() {
    cursor = 0;
    const tree = options.provider ? Component({ accessToken: token, children: null })
      : options.link ? Component({ onPress: () => routes.push(['notifications']) })
        : Component({ accessToken: token, params: options.params, go: (...args) => routes.push(args), back: () => routes.push(['back']) });
    queued.splice(0).forEach(effect => effect());
    return tree;
  }
  function find(predicate, node = render()) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (typeof node.type === 'function') return find(predicate, node.type(node.props));
    for (const child of React.Children.toArray(node.props.children)) {
      const found = find(predicate, child); if (found) return found;
    }
    return null;
  }
  return {
    calls, routes, inbox, timers, listeners, render, find,
    get lateWrites() { return lateWrites; },
    setToken: value => { token = value; }, state: () => render().props.value,
    emit: value => { native.AppState.currentState = value; listeners.forEach(callback => callback(value)); },
    html: () => renderToStaticMarkup(render()),
    async settle() { for (let i = 0; i < 4; i++) { render(); await flush(); } },
    action(label) {
      const node = find(node => node.props.onPress && (node.props.children === label || node.props.accessibilityLabel === label));
      assert.ok(node, `Falta acción ${label}`); return node.props;
    },
    cleanup() { effects.forEach(effect => effect?.cleanup?.()); disposed = true; },
  };
}

test('B3 bandeja muestra condiciones recibidas, tienda, vigencia y estado legible', async t => {
  const h = harness(); t.after(h.cleanup); await h.settle();
  for (const text of ['Sur', 'Café', 'Sin leer', 'Vigente', 'Condiciones recibidas', '$12.50', 'Vigencia:', 'America/Tijuana']) assert.ok(h.html().includes(text), text);
  assert.match(h.html(), /no aplica descuentos automáticos/);
  assert.doesNotMatch(h.html(), /GPIO|SKU|customer-id/);
});

test('B3 vacío y error son distintos y el reintento no inventa datos', async t => {
  let fails = true;
  const h = harness({ get: () => { if (fails) throw new Error('HTTP privado'); return page({ items: [], total: 0, unread_count: 0 }); } });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /No pudimos actualizar tus avisos/);
  assert.doesNotMatch(h.html(), /Aún no tienes avisos|HTTP privado/);
  fails = false; h.action('Reintentar avisos').onPress(); await h.settle();
  assert.match(h.html(), /Aún no tienes avisos/);
});

test('B3 lectura espera respuesta real antes de abrir producto con tienda y retorno', async t => {
  const pending = deferred();
  const h = harness({ params: { page: 2 }, get: () => page({ page: 2, total: 6, total_pages: 2 }),
    read: () => pending.promise });
  t.after(h.cleanup); await h.settle();
  const action = h.action('Café, Sin leer. Ver producto');
  const first = action.onPress(); action.onPress();
  assert.equal(h.calls.filter(c => c[0] === 'read').length, 1);
  assert.deepEqual(h.routes, []);
  assert.equal(h.render().props.busy, true);
  pending.resolve({ id: 'n1', status: 'read', read_at: stamp }); await first;
  assert.deepEqual(h.routes, [['search', { branchId: 'b2', productId: 'p1' }, { page: 2 }]]);
  assert.ok(h.calls.some(c => c[0] === 'refresh'));
});

test('B3 fallo de lectura no marca como leído ni navega y permite reintentar', async t => {
  let fails = true;
  const h = harness({ read: () => { if (fails) throw new Error('timeout'); return { id: 'n1', status: 'read', read_at: stamp }; } });
  t.after(h.cleanup); await h.settle();
  await h.action('Café, Sin leer. Ver producto').onPress();
  assert.match(h.html(), /No pudimos confirmar la lectura/);
  assert.deepEqual(h.routes, []);
  fails = false; await h.action('Café, Sin leer. Ver producto').onPress();
  assert.equal(h.routes[0][0], 'search');
});

test('B3 refresco periódico conserva página y muestra lectura persistida del servidor', async t => {
  let read = false;
  const h = harness({ get: () => page({ items: [note({ status: read ? 'read' : 'unread', read_at: read ? stamp : null })], unread_count: read ? 0 : 1 }) });
  t.after(h.cleanup); await h.settle();
  read = true; h.inbox.revision++; await h.settle();
  assert.match(h.html(), /Leído/);
  assert.equal(h.calls.filter(c => c[0] === 'get').at(-1)[2].page, 1);
});

test('B3 aviso cancelado/modificado/vencido conserva texto y diferencia su estado', async t => {
  for (const [promotion_state, label] of [['cancelled', 'Cancelada'], ['changed', 'Promoción modificada'], ['expired', 'Vencida']]) {
    const h = harness({ get: () => page({ items: [note({ promotion_state })] }) });
    t.after(h.cleanup); await h.settle();
    assert.match(h.html(), new RegExp(label));
    assert.match(h.html(), /Condiciones recibidas/);
  }
});

test('B3 no navega ni escribe tras desmontar durante la lectura', async () => {
  const pending = deferred(), h = harness({ read: () => pending.promise });
  await h.settle();
  const first = h.action('Café, Sin leer. Ver producto').onPress();
  h.cleanup(); pending.resolve({ id: 'n1', status: 'read', read_at: stamp }); await first;
  assert.equal(h.lateWrites, 0);
  assert.deepEqual(h.routes, []);
});

test('B3 enlace no fabrica cero ante error o carga pendiente', () => {
  for (const inbox of [{ unreadCount: null, loading: true }, { unreadCount: 4, error: true }]) {
    const h = harness({ link: true, inbox });
    assert.doesNotMatch(h.html(), /0 sin leer|No tienes avisos sin leer|4 sin leer/);
    h.cleanup();
  }
  const h = harness({ link: true, inbox: { unreadCount: 0 } });
  assert.match(h.html(), /No tienes avisos sin leer/); h.cleanup();
});

test('B3 proveedor se actualiza en primer plano y elimina suscripción/temporizadores al salir', async () => {
  const h = harness({ provider: true }); await h.settle();
  assert.equal(h.state().unreadCount, 1);
  assert.equal(h.listeners.size, 1);
  h.emit('background'); assert.equal(h.timers.size, 0);
  const calls = h.calls.length; h.state().refresh(); await h.settle();
  assert.equal(h.calls.length, calls);
  h.emit('active'); await h.settle(); assert.ok(h.calls.length > calls);
  h.cleanup(); assert.equal(h.listeners.size, 0); assert.equal(h.timers.size, 0);
});

test('B3 cambio de sesión oculta contador previo e ignora respuesta antigua', async () => {
  const pending = deferred();
  const h = harness({ provider: true, get: token => token === 't1' ? pending.promise : page({ unread_count: 0 }) });
  await h.settle();
  h.setToken('t2'); h.render();
  assert.equal(h.state().unreadCount, null);
  await h.settle();
  pending.resolve(page({ unread_count: 9 })); await h.settle();
  assert.equal(h.state().unreadCount, 0);
  h.cleanup();
});
