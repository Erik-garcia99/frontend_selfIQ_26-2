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
const wrap = ({ children }) => React.createElement('div', null, children);
const nav = () => null;
const native = {
  View: wrap, ScrollView: ({ children }) => React.createElement('main', null, children),
  Text: ({ children }) => React.createElement('span', null, children),
  Pressable: ({ children, disabled }) => React.createElement('button', { disabled }, children),
};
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
function find(node, type) {
  if (!React.isValidElement(node)) return null;
  if (node.type === type) return node.props;
  for (const child of React.Children.toArray(node.props.children)) {
    const found = find(child, type); if (found) return found;
  }
  return null;
}
function uiHarness() {
  const slots = [];
  let cursor = 0;
  const components = load('../src/components/maps/MapUI.js', {
    react: { ...React, useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    } },
    'react-native': native,
    '../layout': { BottomNav: nav },
    '../DetailsIcon': { __esModule: true, default: () => null },
    '../safeArea': { useSafeInsets: () => ({ bottom: 20 }) },
    '../../theme/maps': { mapStyles: {} },
  });
  return { components, render(props) { cursor = 0; return components.MapDisclosure(props); } };
}

test('R15 desplegable real no monta contenido cerrado, anuncia estado y permite abrir/cerrar sin acciones de datos', () => {
  const h = uiHarness();
  let mounts = 0;
  const Content = () => { mounts++; return React.createElement('span', null, 'Campos secundarios'); };
  const props = { title: 'Configuración del plano', children: React.createElement(Content) };
  let tree = h.render(props);
  assert.equal(find(tree, native.Pressable).accessibilityState.expanded, false);
  assert.doesNotMatch(renderToStaticMarkup(tree), /Campos secundarios/);
  assert.equal(mounts, 0);
  find(tree, native.Pressable).onPress();
  tree = h.render(props);
  assert.equal(find(tree, native.Pressable).accessibilityState.expanded, true);
  assert.match(renderToStaticMarkup(tree), /Campos secundarios/);
  find(tree, native.Pressable).onPress();
  assert.doesNotMatch(renderToStaticMarkup(h.render(props)), /Campos secundarios/);
});

test('R15 errores de geometría/conflicto pueden mantener visible la corrección y guardado bloquea desplegables', () => {
  const h = uiHarness();
  const props = { title: 'Información del mapa', children: 'Corrección', forceOpen: true };
  let tree = h.render(props);
  assert.equal(find(tree, native.Pressable).accessibilityState.expanded, true);
  assert.equal(find(tree, native.Pressable).disabled, true);
  assert.match(renderToStaticMarkup(tree), /Corrección/);
  tree = h.render({ ...props, forceOpen: false, disabled: true });
  assert.equal(find(tree, native.Pressable).disabled, true);
});

test('R15 marco mantiene scroll, teclado, margen seguro y navegación suave del personal', () => {
  const { components } = uiHarness();
  const tree = components.MapPage({ go() {}, scrollEnabled: false, children: 'Plano' });
  const scroll = find(tree, native.ScrollView);
  assert.equal(scroll.scrollEnabled, false);
  assert.equal(scroll.keyboardShouldPersistTaps, 'handled');
  assert.equal(scroll.contentContainerStyle[1].paddingBottom, 44);
  assert.equal(find(tree, nav).active, 'panel');
  assert.equal(find(tree, nav).appearance, 'soft');
});

test('R15 consulta mantiene permiso existente de edición, sucursal y retorno a Inicio/Tienda', () => {
  let role = 'employee';
  const destinations = [];
  const Map = () => null;
  const Page = ({ children }) => React.createElement('main', null, children);
  const Header = ({ title }) => React.createElement('h1', null, title);
  const Primary = ({ children }) => React.createElement('button', null, children);
  const component = load('../src/screens/maps/PublishedMapScreen.js', {
    react: { ...React, useState: value => [value, () => {}] },
    '../../components/layout': { Info: wrap, Primary },
    '../../components/maps/MapUI': { MapPage: Page, MapHeader: Header },
    '../../components/maps/PublishedMap': { __esModule: true, default: Map },
    '../../context/AuthContext': { useAuth: () => ({ user: { role }, accessToken: 'token' }) },
    '../../context/DeviceContext': { useDevices: () => ({ branchId: 'branch', branches: [{ id: 'branch', name: 'Sucursal real' }] }) },
    '../../utils/staffNavigation': { storeReturnRoute: params => params?.returnTo || 'panel' },
    '../../utils/validation': { canEditMap: user => user.role === 'owner' },
  }).default;
  const render = params => component({ go: route => destinations.push(route), params });
  let tree = render({ returnTo: 'home' });
  assert.equal(find(tree, Map).appearance, 'staff');
  assert.equal(find(tree, Map).branchId, 'branch');
  assert.equal(find(tree, Header).subtitle, 'Sucursal real');
  find(tree, Header).onBack();
  assert.equal(destinations.at(-1), 'home');
  assert.doesNotMatch(renderToStaticMarkup(tree), /Editar mapa/);
  role = 'owner';
  tree = render();
  assert.match(renderToStaticMarkup(tree), /Editar mapa/);
  find(tree, Header).onBack();
  assert.equal(destinations.at(-1), 'panel');
});

test('X y copiar reales tienen etiqueta, zona táctil y bloqueo, sin dispararse al renderizar', () => {
  const calls = [];
  const component = load('../src/components/maps/MapFigureActions.js', {
    'react-native': native,
    'react-native-svg': { __esModule: true, default: () => null, Path: () => null, Rect: () => null },
    '../../theme/account': { accountTokens: {} },
    '../../theme/maps': { mapStyles: {} },
  }).default;
  const props = { handles: [
    { action: 'remove', x: 24, y: 24 }, { action: 'duplicate', x: 100, y: 24 },
    { action: 'resize', x: 24, y: 100 },
  ], elementId: 'figure', onRemove: id => calls.push(['remove', id]), onDuplicate: id => calls.push(['duplicate', id]) };
  const buttons = component(props);
  assert.equal(buttons.length, 2);
  assert.deepEqual(calls, []);
  assert.equal(buttons[0].props.accessibilityLabel, 'Eliminar figura seleccionada');
  assert.equal(buttons[1].props.accessibilityLabel, 'Duplicar figura seleccionada');
  buttons.forEach(button => button.props.onPress());
  assert.deepEqual(calls, [['remove', 'figure'], ['duplicate', 'figure']]);
  component({ ...props, disabled: true }).forEach(button => {
    assert.equal(button.props.disabled, true); button.props.onPress();
  });
  assert.equal(calls.length, 2);
  assert.equal(buttons[0].props.style[1].left, 0);
});

test('mapa del personal resalta el estante recibido y vuelve a Productos con sus filtros, sin mezclar sucursales', () => {
  const routes = [];
  let branchId = 'shop-a';
  const Map = () => null;
  const Page = ({ children }) => React.createElement('main', null, children);
  const Header = () => null;
  const component = load('../src/screens/maps/PublishedMapScreen.js', {
    react: { ...React, useState: value => [value, () => {}] },
    '../../components/layout': { Info: wrap, Primary: wrap },
    '../../components/maps/MapUI': { MapPage: Page, MapHeader: Header },
    '../../components/maps/PublishedMap': { __esModule: true, default: Map },
    '../../context/AuthContext': { useAuth: () => ({ user: { role: 'employee' }, accessToken: 'token' }) },
    '../../context/DeviceContext': { useDevices: () => ({ branchId, branches: [] }) },
    '../../utils/staffNavigation': { storeReturnRoute: () => 'panel' },
    '../../utils/validation': { canEditMap: () => false },
  }).default;
  const params = { branchId: 'shop-a', shelfId: 'shelf-a', back: 'products',
    returnParams: { branchId: 'shop-a', search: 'leche', category: 'Lácteos', page: 2 } };
  const render = () => component({ params, go: (...args) => routes.push(args) });
  let tree = render();
  assert.equal(find(tree, Map).branchId, 'shop-a');
  assert.equal(find(tree, Map).highlightedShelfId, 'shelf-a');
  assert.equal(find(tree, Map).appearance, 'staff');
  assert.equal(find(tree, Header).back, 'Productos');
  find(tree, Header).onBack();
  assert.deepEqual(routes.at(-1), ['products', params.returnParams]);
  branchId = 'shop-b';
  tree = render();
  assert.equal(find(tree, Map).branchId, 'shop-b');
  assert.equal(find(tree, Map).highlightedShelfId, undefined);
  assert.match(renderToStaticMarkup(tree), /La sucursal cambió/);
  find(tree, Header).onBack();
  assert.deepEqual(routes.at(-1), ['products', undefined]);
});

test('MapPage comparte el marco con el cliente sin imponer la barra ni los tokens del personal', () => {
  const { components } = uiHarness();
  const ClientNav = ({ active, appearance }) => React.createElement('nav', { 'data-active': active,
    'data-appearance': appearance });
  const styles = { page: 'client-page', scroll: 'client-scroll', content: 'client-content' };
  const tree = components.MapPage({ go() {}, active: 'map', nav: ClientNav, styles, scrollEnabled: false,
    children: 'Plano' });
  const root = find(tree, native.View);
  assert.equal(root.style, 'client-page');
  const scroll = find(tree, native.ScrollView);
  assert.equal(scroll.style, 'client-scroll');
  assert.equal(scroll.scrollEnabled, false);
  assert.deepEqual(scroll.contentContainerStyle[0], 'client-content');
  const clientNavProps = find(tree, ClientNav);
  assert.equal(clientNavProps.active, 'map');
  assert.equal(clientNavProps.appearance, 'soft');
  const staff = components.MapPage({ go() {}, children: 'Plano' });
  assert.equal(find(staff, nav).active, 'panel');
});
