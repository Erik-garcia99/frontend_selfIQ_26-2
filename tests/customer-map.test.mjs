// Pruebas de composición del mapa del cliente. No certifican SQL real ni
// gestos en teléfono: los servicios y controles nativos están aislados.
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
const tick = () => new Promise(resolve => setImmediate(resolve));

function load(path, replacements) {
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => id in replacements ? replacements[id] : require(id);
  mod._compile(transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code, filename);
  return mod.exports;
}

function find(node, type, predicate = () => true) {
  if (!React.isValidElement(node)) return null;
  if (node.type === type && predicate(node.props)) return node.props;
  for (const child of React.Children.toArray(node.props.children)) {
    const found = find(child, type, predicate);
    if (found) return found;
  }
  return null;
}

const native = {
  View: ({ children, style, ...props }) => React.createElement('div',
    { 'data-style': JSON.stringify(style), ...props }, children),
  ScrollView: ({ children }) => React.createElement('main', null, children),
  Text: ({ children }) => React.createElement('span', null, children),
  Pressable: ({ children, onPress, disabled }) => React.createElement('button', { onClick: onPress, disabled }, children),
  ActivityIndicator: () => React.createElement('span', null, 'Cargando'),
  StyleSheet: { create: styles => styles, hairlineWidth: 1 },
};
const Nav = ({ active, appearance }) => React.createElement('nav',
  { 'data-nav': 'client', 'data-active': active, 'data-appearance': appearance });
const Page = ({ children, go, active, nav: NavCmp = Nav, appearance, styles, scrollEnabled }) =>
  React.createElement('main', { 'data-page': styles?.page, 'data-active': active,
    'data-scroll': String(scrollEnabled) }, children,
  React.createElement(NavCmp, { go, active, appearance }));
const Header = props => React.createElement('header', { 'data-back': props.back,
  'data-title': props.title, 'data-subtitle': props.subtitle }, props.title);
const Map = () => null;
const Selector = ({ appearance }) => React.createElement('div', { 'data-selector': appearance });
const Button = ({ children, onPress, loading, variant }) => React.createElement('button',
  { onClick: onPress, disabled: loading, 'data-variant': variant }, children);
const styles = { group: 'group', row: 'row', separator: 'separator', shelf: 'shelf',
  selected: 'selected', name: 'name', detail: 'detail', count: 'count', notice: 'notice',
  errorText: 'error-text', sectionTitle: 'section-title', noticeError: 'notice-error' };

const allShelves = [
  { id: 'shelf-a', name: 'Refrigerados', location: 'Pasillo norte', product_count: 1, guide_count: 1 },
  { id: 'shelf-b', name: 'Bebidas', location: 'Pasillo sur', product_count: 2, guide_count: 0 },
  { id: 'shelf-c', name: 'Lácteos', location: null, product_count: 3, guide_count: 0 },
];

function harness({ params = {}, shelves = allShelves, page1, fail = false, branches = [{ id: 'shop-a', name: 'Sucursal Centro' }] } = {}) {
  const values = [], effects = [], pending = [], calls = [];
  let cursor = 0, tree = null;
  const hooks = {
    ...React,
    useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial;
      return [values[i], next => { values[i] = typeof next === 'function' ? next(values[i]) : next; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = { current: initial };
      return values[i];
    },
    useCallback(fn) {
      const i = cursor++;
      if (!(i in values)) values[i] = fn;
      return values[i];
    },
    useEffect(callback, deps) {
      const i = cursor++, previous = effects[i];
      if (!previous || deps.some((value, index) => !Object.is(value, previous.deps[index])))
        pending.push(() => { previous?.cleanup?.(); effects[i] = { deps, cleanup: callback() }; });
    },
  };
  const branchState = {
    branches, branchId: branches[0]?.id || null, loadingBranches: false, branchError: '',
    reloadBranches: () => calls.push(['reload-branches']), selectBranch: () => true,
  };
  const component = load('../src/screens/customer/CustomerMapScreen.js', {
    react: hooks,
    'react-native': native,
    '../../components/layout': { ClientBottomNav: Nav, Primary: Button },
    '../../context/AuthContext': { useAuth: () => ({ accessToken: 'token' }) },
    '../../services/customerService': { getCustomerShelves: async (token, branchId, options) => {
      calls.push(['shelves', token, branchId, options]);
      if (fail) throw new Error('DETALLE_INTERNO_SQL');
      if (page1) return page1(options.page);
      return { items: shelves, page: options.page, total_pages: 1 };
    } },
    '../../components/maps/MapUI': { MapHeader: Header, MapPage: Page },
    '../../components/maps/PublishedMap': { __esModule: true, default: Map },
    '../../components/BranchSelector': { __esModule: true, default: Selector },
    '../../utils/useCustomerBranches': { useCustomerBranches: () => branchState },
    '../../theme/customerMap': { customerMapStyles: styles },
  }).default;

  const render = () => {
    cursor = 0;
    tree = component({ params, go: (...args) => calls.push(['go', ...args]), back: () => calls.push(['back']) });
    while (pending.length) pending.shift()();
    return tree;
  };
  const button = text => find(tree, Button, props => React.Children.toArray(props.children).join('') === text);
  return {
    render, calls, branchState,
    tree: () => tree,
    html: () => renderToStaticMarkup(tree),
    button,
    header: () => find(tree, Header),
    screen: () => find(tree, Page),
    map: () => find(tree, Map),
    selector: () => find(tree, Selector),
    shelfViews: () => {
      const found = [];
      const visit = node => {
        if (!React.isValidElement(node)) return;
        if (node.type === native.View && Array.isArray(node.props.style)
          && node.props.style.includes(styles.shelf)) found.push(node.props);
        React.Children.toArray(node.props.children).forEach(visit);
      };
      visit(tree);
      return found;
    },
  };
}

test('el mapa del cliente usa el marco suave y la consulta compacta sin acciones de edición', () => {
  const h = harness({ params: { branchId: 'shop-a', shelfId: 'shelf-a' } });
  h.render();
  assert.equal(h.screen().active, 'map');
  assert.equal(h.screen().nav, Nav);
  assert.equal(h.screen().styles, styles);
  assert.equal(h.screen().scrollEnabled, true);
  assert.match(h.html(), /data-nav="client" data-active="map"/);
  const source = readFileSync(new URL('../src/screens/customer/CustomerMapScreen.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /ClientScreen/);
  assert.match(source, /<MapPage go=\{go\} active="map" nav=\{ClientBottomNav\} styles=\{S\}/);
  assert.equal(h.header().title, 'Mapa y estantes');
  assert.equal(h.header().subtitle, 'Sucursal Centro');
  assert.equal(h.header().back, 'Buscar');
  assert.equal(h.header().plainBack, false);
  assert.equal(h.map().branchId, 'shop-a');
  assert.equal(h.map().appearance, 'customer');
  assert.equal(h.map().highlightedShelfId, 'shelf-a');
  assert.equal(h.selector().appearance, 'home');
  h.header().onBack();
  assert.deepEqual(h.calls.at(-1), ['back']);
  assert.doesNotMatch(h.html(), /Editar mapa|Estantes en el plano/);
});

test('la lista muestra nombres, ubicación y conteos reales y resalta el estante de Buscar', async () => {
  const h = harness({ params: { branchId: 'shop-a', shelfId: 'shelf-a' } });
  h.render(); await tick(); h.render();
  const markup = h.html();
  assert.match(markup, /Refrigerados/);
  assert.match(markup, /Pasillo norte/);
  assert.match(markup, /Sin ubicación registrada/);
  assert.match(markup, /1 producto · 1 con guía/);
  assert.match(markup, /2 productos/);
  const shelves = h.shelfViews();
  assert.equal(shelves.length, 3);
  assert.ok(shelves[0].style.includes(styles.selected), 'El estante venido de Buscar queda resaltado');
  assert.ok(!shelves[1].style.includes(styles.selected), 'No se resalta otro estante');
  assert.doesNotMatch(markup, /nodo|channel|gpio|UUID/i);
});

test('la paginación conserva las páginas anteriores y abre Buscar con la sucursal', async () => {
  const h = harness({ page1: page => ({ items: page === 1 ? [allShelves[0]] : [allShelves[1]],
    page, total_pages: 2 }) });
  h.render(); await tick(); h.render();
  h.button('Cargar más estantes').onPress();
  await tick(); h.render();
  assert.deepEqual(h.calls.filter(call => call[0] === 'shelves').map(call => call[3].page), [1, 2]);
  assert.match(h.html(), /Refrigerados/);
  assert.match(h.html(), /Bebidas/);
  assert.equal(h.button('Cargar más estantes'), null);
  const action = find(h.tree(), Button, props => props.onPress && React.Children.toArray(props.children)
    .join('') === 'Ver productos de este estante');
  action.onPress();
  assert.deepEqual(h.calls.at(-1), ['go', 'search', { shelfId: 'shelf-a', branchId: 'shop-a' }]);
});

test('fallo, lista vacía y cambio de sucursal muestran estados propios sin datos ajenos', async () => {
  const failed = harness({ fail: true });
  failed.render(); await tick(); failed.render();
  assert.match(failed.html(), /No pudimos cargar los estantes/);
  assert.match(failed.html(), /notice-error/);
  assert.doesNotMatch(failed.html(), /DETALLE_INTERNO_SQL|Refrigerados/);
  failed.button('Reintentar').onPress();
  assert.equal(failed.calls.filter(call => call[0] === 'shelves').length, 2);

  const empty = harness({ shelves: [] });
  empty.render(); await tick(); empty.render();
  assert.match(empty.html(), /no tiene estantes registrados/);
  assert.doesNotMatch(empty.html(), /0 productos/);

  const changed = harness();
  changed.render(); await tick(); changed.render();
  assert.match(changed.html(), /Refrigerados/);
  changed.branchState.branchId = 'shop-b';
  changed.render();
  assert.doesNotMatch(changed.html(), /Refrigerados/);
  assert.match(changed.html(), /Cargando/);
});

test('el marco compartido propaga la apariencia suave a la barra del cliente', () => {
  const layout = readFileSync(new URL('../src/components/layout.js', import.meta.url), 'utf8');
  assert.match(layout, /<Nav go=\{go\} active=\{active\} appearance=\{appearance\}/);
  assert.match(layout, /nav=\{ClientBottomNav\} scrollEnabled=\{scrollEnabled\} appearance=\{appearance\}/);
});
