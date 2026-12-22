import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const cache = new Map();
const flush = () => new Promise(done => setImmediate(done));
const product = (extra = {}) => ({
  id: 'p-1', name: 'Café', category: 'Despensa', sale_price: 45,
  shelf_id: 's-1', shelf_name: 'Estante central', location_label: 'Pasillo norte',
  availability: 'available', has_guide: true, ...extra,
});
const branch = (id, name) => ({ id, name, is_open: true, opening_time: '09:00', closing_time: '21:00' });
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

function harness(options = {}) {
  const slots = [], effects = [], queued = [], modules = new Map(), calls = [], routes = [], polls = [];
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
  };
  const wrap = ({ children }) => React.createElement('div', null, children);
  const native = {
    Keyboard: { dismiss: () => {} },
    StyleSheet: { create: value => value, hairlineWidth: 1 },
    View: wrap, ScrollView: wrap,
    Modal: ({ visible, children }) => visible ? React.createElement('section', null, children) : null,
    Text: ({ children }) => React.createElement('span', null, children),
    ActivityIndicator: () => React.createElement('i', null, 'Cargando'),
    TextInput: ({ accessibilityLabel, value, editable }) => React.createElement('input', { 'aria-label': accessibilityLabel, value, readOnly: true, disabled: editable === false }),
    Pressable: ({ children, disabled, accessibilityLabel, onPress }) => React.createElement('button',
      { disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
  };
  const categories = ['Despensa', 'Bebidas', 'Lácteos', 'Limpieza', 'Fruta'];
  const service = {
    getCustomerBranches: async (_token, paging) => {
      calls.push(['branches', paging]);
      return options.branches ? options.branches(paging) : { items: [branch('b-1', 'Centro'), branch('b-2', 'Sur')], total_pages: 1 };
    },
    getCustomerCategories: async (_token, id) => {
      calls.push(['categories', id]);
      return options.categories ? options.categories(id) : { categories };
    },
    getCustomerProducts: async (_token, id, filters) => {
      calls.push(['products', id, filters]);
      return options.products ? options.products(id, filters) : { items: [product()], total_pages: 2 };
    },
  };
  const guideService = {
    newIdempotencyKey: () => 'stable-key',
    createGuideRequest: async args => {
      calls.push(['start', args]);
      return options.start ? options.start(args) : { id: 'g-1', status: 'active', light: 'on', remainingSeconds: 43, location: { shelfName: 'Destino real', reference: 'Fondo' } };
    },
    confirmGuideRequest: async args => {
      calls.push(['confirm', args]);
      return options.confirm ? options.confirm(args) : { id: 'g-1', status: 'confirmed', light: 'off' };
    },
    cancelGuideRequest: async args => {
      calls.push(['cancel', args]);
      return options.cancel ? options.cancel(args) : { id: 'g-1', status: 'cancelled', light: 'off' };
    },
    getGuideRequest: async () => ({}),
  };
  const favoriteService = {
    getFavorites: async (_token, id, filters) => {
      calls.push(['favorites', id, filters]);
      return options.favorites ? options.favorites(id, filters) : { items: [product({ is_favorite: true })], total_pages: 1 };
    },
    saveFavorite: async (_token, id) => {
      calls.push(['save-favorite', id]);
      return options.saveFavorite ? options.saveFavorite(id) : { is_favorite: true };
    },
    removeFavorite: async (_token, id) => {
      calls.push(['remove-favorite', id]);
      return options.removeFavorite ? options.removeFavorite(id) : undefined;
    },
  };
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename); modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return native;
      if (id === 'react-native-svg') return { __esModule: true, default: () => null, Path: () => null };
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => ({ accessToken: 'token' }) };
      if (id.endsWith('/services/branchSelectionService')) return {
        branchSelection: { read: async () => options.rememberedBranchId || null, remember: () => {} },
      };
      if (id.endsWith('/services/customerService')) return service;
      if (id.endsWith('/services/favoriteService')) return favoriteService;
      if (id.endsWith('/services/guideService')) {
        const real = load(resolve(root, 'services/guideService.js'));
        return { ...real, ...guideService };
      }
      if (id === './http') return {};
      if (id.endsWith('/guideControl')) return {
        guideIsOpen: state => ['pending', 'active'].includes(state?.status),
        pollGuide: config => { const poll = { ...config, stopped: false }; polls.push(poll); return () => { poll.stopped = true; }; },
      };
      if (id.endsWith('/components/layout')) return { ClientBottomNav: ({ active, appearance }) => React.createElement('nav', { 'data-active': active, 'data-appearance': appearance }, 'Inicio Buscar Mapa Favoritos Perfil') };
      if (id.endsWith('/components/account')) return { AccountIcon: () => null };
      if (id.endsWith('/ArrowUpRight') || id.endsWith('/ChevronDownIcon')) return { __esModule: true, default: () => null };
      if (id.endsWith('/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
      if (id.endsWith('/ProductsUI')) return {
        ProductSheet: ({ visible, title, children }) => visible ? React.createElement('section', null, title, children) : null,
        CategorySheet: ({ visible, categories, onSelect, onClose }) => visible ? React.createElement('section', null,
          categories.map(category => React.createElement(native.Pressable, { key: category, accessibilityLabel: category, onPress: () => onSelect(category) }, category)),
          React.createElement(native.Pressable, { accessibilityLabel: 'Cerrar categorías', onPress: onClose }, 'Cerrar')) : null,
        CategoryChips: ({ categories, onSelect, onMore }) => React.createElement('div', null,
          ['', ...categories.slice(0, 4)].map(category => React.createElement(native.Pressable, { key: category, accessibilityLabel: category || 'Todas', onPress: () => onSelect(category) }, category || 'Todas')),
          React.createElement(native.Pressable, { accessibilityLabel: 'Más categorías', onPress: onMore }, 'Más')),
        ProductsPager: ({ page, totalPages, onPrevious, onNext }) => totalPages > 1 ? React.createElement('div', null,
          React.createElement(native.Pressable, { accessibilityLabel: 'Página anterior', disabled: page <= 1, onPress: onPrevious }, 'Anterior'),
          `Página ${page} de ${totalPages}`,
          React.createElement(native.Pressable, { accessibilityLabel: 'Página siguiente', disabled: page >= totalPages, onPress: onNext }, 'Siguiente')) : null,
      };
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
  const screenModule = load(resolve(root, 'screens/customer/CustomerSearchScreen.js'));
  function render() {
    cursor = 0;
    const tree = screenModule.default({ go: (...args) => routes.push(args), back: () => {}, params: options.params, favoritesOnly: options.favoritesOnly });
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
    calls, routes, polls, render, find, load: screenModule.loadSearchProducts,
    html: () => renderToStaticMarkup(render()),
    async settle() { for (let i = 0; i < 4; i++) { render(); await flush(); } return render(); },
    action(label) {
      const node = find(node => node.props.onPress && (node.props.accessibilityLabel === label || node.props.children === label));
      assert.ok(node, `Falta acción ${label}`); return node.props;
    },
    cleanup() { for (const effect of effects) effect?.cleanup?.(); },
  };
}

test('R12/B1 muestra productos reales, ubicación, guía y favoritos funcionales', async t => {
  const h = harness(); t.after(h.cleanup); await h.settle();
  const html = h.html();
  for (const label of ['Café', '$45.00', 'Disponible en repisa', 'Estante central', 'Pasillo norte', 'Guíame', 'Ver ubicación']) assert.ok(html.includes(label), label);
  assert.match(html, /data-active="search" data-appearance="soft"/);
  assert.match(html, /Agregar a favoritos: Café/);
  assert.doesNotMatch(html, /próximamente|\bLED\b|📍|💡/i);
  assert.equal(h.action('Página anterior').disabled, true);
});

test('B1 guardar y quitar esperan confirmación y bloquean doble pulsación', async t => {
  const pending = deferred();
  const h = harness({ saveFavorite: () => pending.promise });
  t.after(h.cleanup); await h.settle();
  const action = h.action('Agregar a favoritos: Café');
  const first = action.onPress(); action.onPress();
  assert.equal(h.calls.filter(call => call[0] === 'save-favorite').length, 1);
  assert.equal(h.action('Agregar a favoritos: Café').disabled, true);
  pending.resolve({ is_favorite: true }); await first; await h.settle();
  const remove = h.action('Quitar de favoritos: Café');
  assert.equal(remove.accessibilityState.selected, true);
  await remove.onPress(); await h.settle();
  assert.equal(h.calls.filter(call => call[0] === 'remove-favorite').length, 1);
  assert.equal(h.action('Agregar a favoritos: Café').accessibilityState.selected, false);
});

test('B1 fallo de guardado no inventa éxito ni expone errores internos', async t => {
  const h = harness({ saveFavorite: () => { throw new Error('HTTP 500 secreto'); } });
  t.after(h.cleanup); await h.settle();
  await h.action('Agregar a favoritos: Café').onPress(); await h.settle();
  assert.match(h.html(), /No pudimos confirmar el cambio en favoritos/);
  assert.doesNotMatch(h.html(), /HTTP 500|secreto/);
  assert.equal(h.action('Agregar a favoritos: Café').disabled, false);
});

test('B1 Favoritos usa su endpoint y mantiene ubicación y guía compartidas', async t => {
  const h = harness({ favoritesOnly: true, params: { branchId: 'b-2' } });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /Tus productos guardados/);
  assert.match(h.html(), /data-active="favorites"/);
  assert.equal(h.calls.filter(call => call[0] === 'products').length, 0);
  assert.equal(h.calls.filter(call => call[0] === 'favorites').at(-1)[1], 'b-2');
  h.action('Ver ubicación de Café').onPress();
  assert.equal(h.routes.at(-1)[1].branchId, 'b-2');
  await h.action('Guíame a Café').onPress(); await h.settle();
  assert.match(h.html(), /Destino real/);
});

test('B1 quitar el último favorito vuelve al vacío real con acceso a Buscar', async t => {
  let saved = true;
  const h = harness({
    favoritesOnly: true,
    favorites: () => ({ items: saved ? [product({ is_favorite: true })] : [], total_pages: 1 }),
    removeFavorite: () => { saved = false; },
  });
  t.after(h.cleanup); await h.settle();
  await h.action('Quitar de favoritos: Café').onPress(); await h.settle();
  assert.match(h.html(), /Aún no tienes favoritos/);
  h.action('Buscar productos').onPress();
  assert.deepEqual(h.routes.at(-1), ['search', { branchId: 'b-1' }]);
});

test('B1 quitar el último producto de una página corrige la paginación', async t => {
  let saved = true;
  const h = harness({
    favoritesOnly: true, params: { page: 2 },
    favorites: () => ({ items: saved ? [product({ is_favorite: true })] : [], total_pages: saved ? 2 : 1 }),
    removeFavorite: () => { saved = false; },
  });
  t.after(h.cleanup); await h.settle();
  await h.action('Quitar de favoritos: Café').onPress(); await h.settle();
  assert.equal(h.calls.filter(call => call[0] === 'favorites').at(-1)[2].page, 1);
});

test('B1 error de Favoritos se distingue de una lista vacía y permite reintento', async t => {
  let fails = true;
  const h = harness({ favoritesOnly: true, favorites: () => {
    if (fails) throw new Error('interno');
    return { items: [], total_pages: 1 };
  } });
  t.after(h.cleanup); await h.settle();
  assert.doesNotMatch(h.html(), /Aún no tienes favoritos/);
  fails = false; h.action('Reintentar').onPress(); await h.settle();
  assert.match(h.html(), /Aún no tienes favoritos/);
});

test('B1 una respuesta de guardado después de desmontar no cambia la pantalla', async t => {
  const pending = deferred();
  const h = harness({ saveFavorite: () => pending.promise });
  await h.settle();
  const first = h.action('Agregar a favoritos: Café').onPress();
  h.cleanup(); pending.resolve({ is_favorite: true }); await first;
  assert.equal(h.action('Agregar a favoritos: Café').accessibilityState.selected, false);
});

test('precio ausente no se convierte en cero; falta de lectura no significa agotado', async t => {
  const h = harness({ products: () => ({ items: [product({ sale_price: null, availability: 'no_data', availability_label: 'Disponible' })], total_pages: 1 }) });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /Precio sin informar/);
  assert.match(h.html(), /Sin información reciente/);
  assert.doesNotMatch(h.html(), /\$0\.00|Agotado|Disponible</);
});

test('agotado no ofrece guía; cero real sí es un precio válido', async t => {
  const h = harness({ products: () => ({ items: [product({ sale_price: 0, availability: 'out_of_stock' })], total_pages: 1 }) });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /\$0\.00/);
  assert.match(h.html(), /Agotado en repisa/);
  assert.equal(h.find(node => node.props.accessibilityLabel === 'Guíame a Café'), null);
});

test('búsqueda y categorías reinician la página y usan el servicio existente', async t => {
  const h = harness(); t.after(h.cleanup); await h.settle();
  h.action('Página siguiente').onPress(); await h.settle();
  assert.equal(h.calls.filter(c => c[0] === 'products').at(-1)[2].page, 2);
  h.action('Despensa').onPress(); await h.settle();
  assert.equal(h.calls.filter(c => c[0] === 'products').at(-1)[2].page, 1);
  h.find(node => node.props.onChangeText && node.props.accessibilityLabel === 'Buscar productos').props.onChangeText('pan');
  h.render();
  await new Promise(done => setTimeout(done, 320));
  await h.settle();
  assert.deepEqual(h.calls.filter(c => c[0] === 'products').at(-1)[2], { q: 'pan', category: 'Despensa', page: 1, pageSize: 5 });
  h.action('Más categorías').onPress(); h.render(); h.action('Fruta').onPress(); await h.settle();
  assert.match(h.html(), /Categoría: Fruta/);
});

test('ubicación lleva tienda y estante y guarda filtros para Volver', async t => {
  const h = harness({ params: { branchId: 'b-2', query: 'café', category: 'Despensa', page: 2 } });
  t.after(h.cleanup); await h.settle();
  h.action('Ver ubicación de Café').onPress();
  assert.deepEqual(h.routes[0], ['map', { shelfId: 's-1', branchId: 'b-2' }, { branchId: 'b-2', query: 'café', category: 'Despensa', page: 2, shelfId: null }]);
  assert.ok(h.calls.filter(c => c[0] === 'products').every(c => c[1] === 'b-2'));
});

test('cambio de tienda descarta respuestas viejas y reinicia filtros', async t => {
  const old = deferred();
  const h = harness({ products: id => id === 'b-1' ? old.promise : { items: [product({ name: 'Producto del Sur' })], total_pages: 1 } });
  t.after(h.cleanup); await h.settle();
  h.action('Cambiar de tienda').onPress(); await h.settle();
  h.action('Sur').onPress(); await h.settle();
  old.resolve({ items: [product({ name: 'Respuesta vieja' })], total_pages: 1 }); await h.settle();
  assert.match(h.html(), /Producto del Sur/);
  assert.doesNotMatch(h.html(), /Respuesta vieja/);
});

test('fallo de productos ofrece reintento sin aparentar catálogo vacío ni exponer errores internos', async t => {
  let fails = true;
  const h = harness({ products: () => { if (fails) throw new Error('HTTP 500 secreto'); return { items: [product()], total_pages: 1 }; } });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /No pudimos cargar los productos/);
  assert.doesNotMatch(h.html(), /HTTP 500|No hay productos/);
  fails = false; h.action('Reintentar').onPress(); await h.settle();
  assert.match(h.html(), /Café/);
});

test('selector consulta de nuevo y hace accesibles tiendas fuera de la primera página', async t => {
  const h = harness({ branches: ({ page }) => ({ items: page === 1 ? [branch('b-1', 'Centro')] : [branch('b-2', 'Sur')], total_pages: 2 }) });
  t.after(h.cleanup); await h.settle();
  h.action('Cambiar de tienda').onPress(); await h.settle();
  h.action('Sur').onPress(); await h.settle();
  assert.equal(h.calls.filter(c => c[0] === 'branches').length, 4);
  assert.match(h.html(), /Sur/);
});

test('filtro de estante consulta todas las páginas antes de filtrar y paginar', async t => {
  const h = harness({ products: (_id, { page }) => ({
    items: page === 1 ? [product({ shelf_id: 'otro' })] : [product({ id: 'en-segunda', shelf_id: 'buscado' })],
    total_pages: 2,
  }) });
  t.after(h.cleanup);
  const data = await h.load('token', 'b-1', { query: '', category: '', shelfId: 'buscado', page: 1 });
  assert.deepEqual(data.items.map(p => p.id), ['en-segunda']);
  assert.equal(data.total_pages, 1);
  assert.equal(h.calls.filter(c => c[0] === 'products').length, 2);
});

test('guía usa destino y tiempo del servidor y bloquea el doble inicio', async t => {
  const pending = deferred();
  const h = harness({ start: () => pending.promise }); t.after(h.cleanup); await h.settle();
  const action = h.action('Guíame a Café');
  const first = action.onPress(); action.onPress();
  assert.equal(h.calls.filter(c => c[0] === 'start').length, 1);
  pending.resolve({ id: 'g-1', status: 'active', light: 'on', remainingSeconds: 17, location: { shelfName: 'Destino del servidor' } });
  await first; await h.settle();
  assert.match(h.html(), /Destino del servidor/);
  assert.match(h.html(), /17 s/);
  assert.doesNotMatch(h.html(), /60 s/);
});

test('confirmar guía mantiene el panel ante fallo y permite reintentar sin éxito ficticio', async t => {
  let fails = true;
  const h = harness({ confirm: () => { if (fails) throw new Error('HTTP 500'); return { id: 'g-1', status: 'confirmed', light: 'off' }; } });
  t.after(h.cleanup); await h.settle(); await h.action('Guíame a Café').onPress(); await h.settle();
  await h.action('Ya lo encontré').onPress(); await h.settle();
  assert.match(h.html(), /No pudimos confirmar el cierre/);
  assert.doesNotMatch(h.html(), /Guía finalizada/);
  fails = false; await h.action('Ya lo encontré').onPress(); await h.settle();
  assert.match(h.html(), /Guía finalizada/);
  h.action('Cerrar').onPress(); await h.settle();
  assert.doesNotMatch(h.html(), /Destino real/);
});

test('cancelar espera respuesta real y el polling no atribuye encendido a pending', async t => {
  const h = harness({ start: () => ({ id: 'g-1', status: 'pending', light: 'unknown' }) });
  t.after(h.cleanup); await h.settle(); await h.action('Guíame a Café').onPress(); await h.settle();
  assert.match(h.html(), /Activando la guía/);
  assert.doesNotMatch(h.html(), /Sigue la luz hasta/);
  await h.action('Cancelar guía').onPress(); await h.settle();
  assert.match(h.html(), /Guía cancelada/);
  assert.equal(h.calls.filter(c => c[0] === 'cancel').length, 1);
  assert.ok(h.polls.every(p => p.stopped));
});

test('reintentar inicio conserva clave de idempotencia y desmontar ignora respuesta tardía', async t => {
  let fails = true;
  const pending = deferred();
  const h = harness({ start: () => { if (fails) throw new Error('Timeout'); return pending.promise; } });
  t.after(h.cleanup); await h.settle(); await h.action('Guíame a Café').onPress(); await h.settle();
  fails = false;
  const retry = h.action('Reintentar guía').onPress();
  h.cleanup();
  pending.resolve({ id: 'g-1', status: 'active', light: 'on' }); await retry;
  const calls = h.calls.filter(c => c[0] === 'start');
  assert.equal(calls.length, 2);
  assert.equal(calls[0][1].idempotencyKey, calls[1][1].idempotencyKey);
  assert.equal(h.polls.length, 0);
});

test('Volver desde mapa restaura realmente sucursal, búsqueda, categoría y página en el navegador', () => {
  const filename = resolve(root, 'app/AppNavigator.js');
  const slots = [];
  let cursor = 0;
  const mod = new Module(filename);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return {
      ...React,
      useState(initial) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = initial;
        return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
      },
    };
    if (id.endsWith('/context/AuthContext')) return { useAuth: () => ({ accessToken: 'token' }) };
    if (id.endsWith('/context/CustomerInboxContext')) return { CustomerInboxProvider: ({ children }) => children };
    if (id.startsWith('.')) return { __esModule: true, default: () => null };
    return require(id);
  };
  mod._compile(transformSync(`${readFileSync(filename, 'utf8')}\nexport { CustomerNavigator };`, {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code, filename);
  const render = () => { cursor = 0; return mod.exports.CustomerNavigator().props.children; };
  render().props.go('search', { branchId: 'b-2' });
  const snapshot = { branchId: 'b-2', query: 'arroz', category: 'Despensa', page: 3, shelfId: null };
  render().props.go('map', { branchId: 'b-2', shelfId: 's-1' }, snapshot);
  assert.equal(render().key, 'map');
  render().props.back();
  assert.equal(render().key, 'search');
  assert.deepEqual(render().props.params, snapshot);
  render().props.back();
  assert.equal(render().key, 'home');
  render().props.go('notifications', { page: 2 });
  render().props.go('search', { branchId: 'b-2', productId: 'product-from-notice' }, { page: 2 });
  assert.deepEqual(render().props.params, { branchId: 'b-2', productId: 'product-from-notice' });
  render().props.back();
  assert.equal(render().key, 'notifications');
  assert.deepEqual(render().props.params, { page: 2 });
});

test('B3 aviso abre el producto exacto de su sucursal y permite salir del filtro', async t => {
  const h = harness({ rememberedBranchId: 'b-1', params: { branchId: 'b-2', productId: 'p-1' } });
  t.after(h.cleanup); await h.settle();
  assert.equal(h.calls.filter(c => c[0] === 'products').at(-1)[2].productId, 'p-1');
  assert.equal(h.calls.filter(c => c[0] === 'products').at(-1)[1], 'b-2');
  assert.match(h.html(), /Producto del aviso/);
  h.action('Ver todo el catálogo').onPress(); await h.settle();
  assert.equal(h.calls.filter(c => c[0] === 'products').at(-1)[2].productId, undefined);
});

test('B3 producto retirado no se sustituye por otro de nombre parecido', async t => {
  const h = harness({ params: { branchId: 'b-2', productId: 'retirado' },
    products: () => ({ items: [], total_pages: 1 }) });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /Este producto ya no está disponible en el catálogo/);
  assert.doesNotMatch(h.html(), /Guíame a/);
});

test('B3 tienda retirada exige decisión explícita antes de buscar en otra', async t => {
  const h = harness({ params: { branchId: 'retirada', productId: 'p-1' } });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /La tienda de este aviso ya no está disponible/);
  assert.doesNotMatch(h.html(), /Disponible en repisa/);
  h.action('Buscar en otra tienda').onPress(); await h.settle();
  assert.doesNotMatch(h.html(), /La tienda de este aviso ya no está disponible/);
});

test('fallo de sucursales no aparenta tienda vacía y permite recuperar la consulta', async t => {
  let fails = true;
  const h = harness({ branches: () => {
    if (fails) throw new Error('HTTP 503 interno');
    return { items: [branch('b-1', 'Centro')], total_pages: 1 };
  } });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /No pudimos cargar las tiendas/);
  assert.doesNotMatch(h.html(), /No hay tiendas disponibles|HTTP 503/);
  assert.equal(h.calls.filter(c => c[0] === 'products').length, 0);
  fails = false; h.action('Reintentar').onPress(); await h.settle();
  assert.match(h.html(), /Café/);
});

test('sin tiendas ni productos no fabrica datos y categorías fallidas no impiden buscar', async t => {
  const empty = harness({ branches: () => ({ items: [], total_pages: 1 }) });
  t.after(empty.cleanup); await empty.settle();
  assert.match(empty.html(), /No hay tiendas disponibles/);
  assert.equal(empty.calls.filter(c => c[0] === 'products').length, 0);
  const h = harness({
    categories: () => { throw new Error('interno'); },
    products: () => ({ items: [], total_pages: 1 }),
  });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /No pudimos cargar las categorías/);
  assert.match(h.html(), /No hay productos para mostrar/);
  assert.doesNotMatch(h.html(), /\$0|0 productos|interno/);
});

test('cancelación fallida y cierre pendiente mantienen la guía visible y nunca afirman apagado', async t => {
  let fails = true;
  const h = harness({ cancel: () => {
    if (fails) throw new Error('Sin conexión');
    return { id: 'g-1', status: 'active', light: 'unknown', closing: true };
  } });
  t.after(h.cleanup); await h.settle(); await h.action('Guíame a Café').onPress(); await h.settle();
  await h.action('Cancelar guía').onPress(); await h.settle();
  assert.match(h.html(), /No pudimos confirmar el cierre/);
  assert.doesNotMatch(h.html(), /Guía cancelada/);
  fails = false; await h.action('Cancelar guía').onPress(); await h.settle();
  assert.match(h.html(), /Apagando la guía/);
  assert.equal(h.action('Cancelar guía').disabled, true);
  h.polls.at(-1).onState({ id: 'g-1', status: 'failed', reason: 'off_unverified', light: 'unknown' });
  await h.settle();
  assert.match(h.html(), /No se pudo confirmar que la luz se apagara/);
});
