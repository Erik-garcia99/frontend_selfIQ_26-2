import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');

const products = [
  { id: 'p1', sku: 'SKU-1', name: 'Leche entera', active: true },
  { id: 'p2', sku: 'SKU-2', name: 'Café molido', active: false },
  { id: 'p3', sku: 'SKU-3', name: 'Agua natural', active: true },
];
const allCategories = ['Abarrotes', 'Bebidas', 'Lácteos', 'Limpieza', 'Farmacia', 'Panadería'];
let role = 'owner';
let catalogState = {};
let catalogCalls = [];
let catalogReloads = 0;
let created = [];
let drafts = [];
let mutateAction = async (operation, payload) => {
  created.push([operation, payload]);
  return { id: 'p4', name: payload.name };
};
let hooks = null;

const ui = {
  useDevices: () => ({
    branchId: 'shop-a',
    mutate: (...args) => mutateAction(...args),
    setDraft: draft => drafts.push(draft),
  }),
};

function load(name, all = false) {
  const filename = fileURLToPath(new URL(`../src/screens/devices/${name}.js`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === './DeviceUI') return ui;
    if (id === './ProductsUI') return load('ProductsUI', true);
    if (id === '../../theme/products') return load('../../theme/products', true);
    if (id === '../../theme/shelves') return load('../../theme/shelves', true);
    if (id === './shelves') return load('../../theme/shelves', true);
    if (id === './home' || id === '../../theme/home') return load('../../theme/home', true);
    if (id === '../../components/layout') return { BottomNav: () => React.createElement('nav', null, 'Inicio · Tienda · Alertas · Cuenta') };
    if (id === '../../components/account') return { AccountIcon: () => null };
    if (id === '../../components/BranchSwitcher') return { __esModule: true, default: () => React.createElement('button', null, 'Cambiar tienda') };
    if (id === '../../components/ArrowUpRight') return { __esModule: true, default: () => React.createElement('svg', { 'data-arrow': true }) };
    if (id === '../../components/ChevronDownIcon') return { __esModule: true, default: () => React.createElement('svg', { 'data-chevron': true }) };
    if (id === '../../components/safeArea') return { useSafeInsets: () => ({ bottom: 0 }) };
    if (id === '../../utils/useCatalog') return {
      useCatalog: args => {
        catalogCalls.push(args);
        return { ...catalogState, reload: () => { catalogReloads += 1; } };
      },
    };
    if (id === '../../utils/useDebouncedValue') return { useDebouncedValue: value => value };
    if (id === 'react') return hooks ? { ...React, ...hooks } : React;
    if (id === 'react-native') return rn;
    if (id === '../../utils/errorMessages') return { describeError: error => ({ message: error.message }) };
    if (id === '../../context/AuthContext') return { useAuth: () => ({ user: { role }, accessToken: 'test' }) };
    if (id === '../../utils/validation') return { canManage: user => user.role === 'owner' };
    return require(id);
  };
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  });
  mod._compile(code, filename);
  return all ? mod.exports : mod.exports.default;
}

const skipped = [
  'placeholderTextColor', 'autoCapitalize', 'editable', 'onChangeText',
  'scrollEnabled', 'keyboardShouldPersistTaps', 'animationType', 'transparent',
  'onRequestClose', 'contentContainerStyle', 'accessibilityViewIsModal',
];
const domProps = props => Object.fromEntries(Object.entries(props)
  .filter(([key]) => (!key.startsWith('accessibility') || key === 'accessibilityLabel') && !skipped.includes(key))
  .map(([key, value]) => key === 'accessibilityLabel' ? ['aria-label', value] : [key, value]));
const rn = {
  StyleSheet: { create: styles => styles },
  KeyboardAvoidingView: ({ children }) => React.createElement('div', null, children),
  ScrollView: ({ children }) => React.createElement('main', null, children),
  Modal: ({ children, visible }) => visible ? React.createElement('div', null, children) : null,
  Pressable: ({ children, style, ...props }) => React.createElement('div', {
    ...domProps(props), style: typeof style === 'function' ? style({ pressed: false }) : style,
  }, typeof children === 'function' ? children({ pressed: false }) : children),
  TextInput: props => React.createElement('input', domProps(props)),
  Text: ({ children, ...props }) => React.createElement('span', domProps(props), children),
  View: ({ children, ...props }) => React.createElement('div', domProps(props), children),
};

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function reset(categories = []) {
  role = 'owner';
  catalogState = {
    loading: false, error: '', items: products, total: products.length,
    totalPages: 1, categories,
  };
  catalogCalls = [];
  catalogReloads = 0;
  created = [];
  drafts = [];
  mutateAction = async (operation, payload) => {
    created.push([operation, payload]);
    return { id: 'p4', name: payload.name };
  };
}

// Conserva los useState reales entre renders para ejecutar los callbacks.
function harness(params) {
  const values = [], destinations = [], navigation = [];
  let cursor = 0;
  hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], next => {
        values[index] = typeof next === 'function' ? next(values[index]) : next;
      }];
    },
  };
  let components;
  try { components = load('ProductsScreen', true); } finally { hooks = null; }
  function render() {
    cursor = 0;
    return components.ProductsWorkspace({ params, go: (route, nextParams) => {
      destinations.push(route); navigation.push([route, nextParams]);
    } });
  }
  function find(predicate) {
    let found;
    function visit(node) {
      if (!React.isValidElement(node) || found) return;
      if (predicate(node)) { found = node; return; }
      if (node.props.visible === false) return;
      let current = node;
      if (typeof current.type === 'function') {
        try { current = current.type(current.props); } catch { return; }
        if (!React.isValidElement(current)) return;
        visit(current);
        return;
      }
      React.Children.forEach(current.props.children ?? null, visit);
    }
    visit(render());
    return found;
  }
  function button(label) {
    const found = find(node => node.props.children === label && typeof node.props.onPress === 'function');
    assert.ok(found, `Falta el botón ${label}`);
    return found;
  }
  function labelled(label) {
    const found = find(node => (node.props.accessibilityLabel === label || node.props.label === label)
      && typeof node.props.onPress === 'function');
    assert.ok(found, `Falta la acción ${label}`);
    return found;
  }
  function field(label) {
    const found = find(node => node.props.accessibilityLabel === label && typeof node.props.onChangeText === 'function');
    assert.ok(found, `Falta el campo ${label}`);
    return found;
  }
  return { render, find, button, labelled, field, destinations, navigation, values };
}

test('R7 conserva la ruta products y el marco compartido del personal', () => {
  const navigator = source('../src/app/AppNavigator.js');
  assert.ok(navigator.includes("'products', 'shelves'"));
  const panel = source('../src/screens/PanelScreen.js');
  assert.ok(panel.includes("go('products')"));
  const uiCode = source('../src/screens/devices/ProductsUI.js');
  assert.ok(uiCode.includes('BranchSwitcher'));
  assert.ok(uiCode.includes('appearance="soft"'));
  assert.ok(uiCode.includes('ArrowUpRight'), 'La guía usa la flecha aprobada para navegar');
  const theme = source('../src/theme/products.js');
  assert.ok(theme.includes("from './home'"), 'Los colores salen de los tokens compartidos');
});

test('el catálogo muestra nombres, SKU y estado reales, sin datos de ejemplo', () => {
  reset();
  const { render } = harness();
  const markup = renderToStaticMarkup(render());
  assert.ok(markup.includes('Productos'));
  assert.ok(markup.includes('Volver a Tienda'));
  assert.ok(markup.includes('Cambiar tienda'));
  assert.ok(markup.includes('Inicio · Tienda · Alertas · Cuenta'));
  assert.ok(markup.includes('Leche entera'));
  assert.ok(markup.includes('SKU · SKU-1'));
  assert.ok(markup.includes('Café molido'));
  assert.ok(markup.includes('Activo'));
  assert.ok(markup.includes('Inactivo'));
  assert.ok(markup.includes('3 productos'));
  assert.ok(markup.includes('Probar guía con luz'));
  assert.ok(!markup.includes('Control de LED'));
  assert.ok(!markup.includes('Ej. SKU-001'));
  assert.ok(!markup.includes('undefined'));
  assert.deepEqual(catalogCalls[0], { accessToken: 'test', branchId: 'shop-a', q: '', category: '', page: 1 });
});

test('la búsqueda llega al catálogo paginado y sanea los estados vacíos', () => {
  reset();
  const { render, field } = harness();
  field('Buscar productos').props.onChangeText('cafe');
  let markup = renderToStaticMarkup(render());
  assert.equal(catalogCalls.at(-1).q, 'cafe');
  assert.equal(catalogCalls.at(-1).page, 1);

  catalogState = { ...catalogState, items: [], total: 0 };
  markup = renderToStaticMarkup(render());
  assert.ok(markup.includes('Ningún producto coincide'));
  assert.ok(markup.includes('Prueba con otro nombre o categoría.'));
  assert.ok(!markup.includes('0 productos'));
});

test('carga, error y catálogo vacío son estados distintos del resultado real', () => {
  reset();
  catalogState = { ...catalogState, loading: true };
  let markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('Cargando catálogo'));
  assert.ok(!markup.includes('Leche entera'));

  reset();
  catalogState = { ...catalogState, error: 'Error HTTP 500' };
  markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('No pudimos cargar el catálogo'));
  assert.ok(markup.includes('Reintentar'));
  assert.ok(!markup.includes('Error HTTP 500'));
  assert.ok(!markup.includes('Leche entera'));

  reset();
  catalogState = { ...catalogState, items: [], total: 0 };
  markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('Todavía no hay productos'));
  assert.ok(!markup.includes('Ningún producto coincide'));
});

test('categorías reales: cuatro visibles, acceso «Más» con icono y lista completa en panel', () => {
  reset(allCategories);
  const { render, labelled } = harness();
  let markup = renderToStaticMarkup(render());
  for (const name of ['Todas', 'Abarrotes', 'Bebidas', 'Lácteos', 'Limpieza']) assert.ok(markup.includes(name), name);
  assert.ok(!markup.includes('Farmacia'), 'La quinta categoría no se muestra en la fila');
  assert.ok(markup.includes('Más categorías'));
  assert.ok(markup.includes('data-chevron="true"'), 'Usa el icono aportado por el usuario');

  labelled('Más categorías').props.onPress();
  markup = renderToStaticMarkup(render());
  assert.ok(markup.includes('Farmacia'));
  assert.ok(markup.includes('Panadería'));
  assert.ok(markup.includes('Elegida'), 'La selección se dice con texto, no solo color');

  labelled('Farmacia').props.onPress();
  render();
  assert.equal(catalogCalls.at(-1).category, 'Farmacia');
  assert.equal(catalogCalls.at(-1).page, 1, 'Cambiar de categoría vuelve a la primera página');
  assert.ok(!renderToStaticMarkup(render()).includes('Panadería'), 'El panel se cierra al elegir');
});

test('sin más de cuatro categorías no aparece el acceso «Más»', () => {
  reset(['Bebidas', 'Lácteos']);
  const markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('Bebidas'));
  assert.ok(!markup.includes('Más categorías'));
});

test('la paginación muestra siete por página y mueve la página al servidor', () => {
  reset();
  catalogState = { ...catalogState, total: 21, totalPages: 3 };
  const { render, labelled } = harness();
  let markup = renderToStaticMarkup(render());
  assert.ok(markup.includes('Página 1 de 3'));
  assert.equal(labelled('Página anterior').props.disabled, true);
  assert.equal(labelled('Página siguiente').props.disabled, false);

  labelled('Página siguiente').props.onPress();
  markup = renderToStaticMarkup(render());
  assert.equal(catalogCalls.at(-1).page, 2);
  assert.ok(markup.includes('Página 2 de 3'));

  labelled('Página siguiente').props.onPress();
  render();
  assert.equal(catalogCalls.at(-1).page, 3);
  assert.equal(labelled('Página siguiente').props.disabled, true);
});

test('el alta vive en un panel, envía SKU y nombre recortados y confirma solo tras respuesta real', async () => {
  reset();
  const h = harness();
  assert.equal(h.find(node => node.props.children === 'Guardar producto'), undefined);
  h.button('Nuevo producto').props.onPress();
  assert.ok(renderToStaticMarkup(h.render()).includes('Guardar producto'));
  assert.equal(h.button('Guardar producto').props.disabled, true);

  h.field('SKU').props.onChangeText('  SKU-9  ');
  h.field('Nombre del producto').props.onChangeText('  Pan integral  ');
  assert.equal(h.button('Guardar producto').props.disabled, false);
  h.button('Guardar producto').props.onPress();
  await settle();

  assert.deepEqual(created, [['createProduct', { sku: 'SKU-9', name: 'Pan integral' }]]);
  assert.equal(catalogReloads, 1);
  assert.equal(catalogCalls.at(-1).category, '', 'Tras crear se limpia el filtro para ver el producto');
  const markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Pan integral') && markup.includes('creado.'));
  assert.equal(markup.includes('Guardar producto'), false);
});

test('un fallo conserva lo escrito, permite reintentar y cancelar limpia el borrador', async () => {
  reset();
  mutateAction = async () => { throw new Error('sin conexión con el servidor'); };
  const h = harness();
  h.button('Nuevo producto').props.onPress();
  h.field('SKU').props.onChangeText('SKU-7');
  h.field('Nombre del producto').props.onChangeText('Aceite');
  h.button('Guardar producto').props.onPress();
  await settle();

  let markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('No se pudo guardar'));
  assert.ok(markup.includes('sin conexión con el servidor'));
  assert.equal(h.field('SKU').props.value, 'SKU-7');
  assert.equal(h.field('Nombre del producto').props.value, 'Aceite');
  assert.equal(catalogReloads, 0);

  mutateAction = async (operation, payload) => { created.push([operation, payload]); return { id: 'p5', name: payload.name }; };
  h.button('Guardar producto').props.onPress();
  await settle();
  assert.deepEqual(created, [['createProduct', { sku: 'SKU-7', name: 'Aceite' }]]);
  const savedMarkup = renderToStaticMarkup(h.render());
  assert.ok(savedMarkup.includes('Aceite') && savedMarkup.includes('creado.'));

  h.button('Nuevo producto').props.onPress();
  h.field('SKU').props.onChangeText('SKU-8');
  h.button('Cancelar').props.onPress();
  assert.equal(h.find(node => node.props.children === 'Guardar producto'), undefined);
  h.button('Nuevo producto').props.onPress();
  assert.equal(h.field('SKU').props.value, '');
});

test('los permisos y el retorno se conservan: sin administración no hay alta ni guía', () => {
  reset();
  role = 'employee';
  let markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('Leche entera'));
  assert.ok(!markup.includes('Nuevo producto'));
  assert.ok(!markup.includes('Probar guía con luz'));
  assert.ok(markup.includes('Actualizar'));

  reset();
  const h = harness();
  h.labelled('Volver a Tienda').props.onPress();
  h.labelled('Probar guía con luz').props.onPress();
  assert.deepEqual(h.destinations, ['panel', 'test-product-light']);
  assert.deepEqual(drafts, [{ controlBack: 'products' }]);
});

test('empleado puede ver ubicación real en mapa sin funciones administrativas y conserva filtros para volver', () => {
  reset(['Lácteos']);
  role = 'employee';
  catalogState = { ...catalogState, total: 21, totalPages: 3, items: [
    { ...products[0], shelfId: 'shelf-a', shelfName: 'Refrigerados', location: 'Pasillo norte' },
    products[1],
  ] };
  const h = harness();
  h.field('Buscar productos').props.onChangeText('leche');
  h.labelled('Lácteos').props.onPress();
  h.labelled('Página siguiente').props.onPress();
  const html = renderToStaticMarkup(h.render());
  assert.match(html, /Refrigerados · Pasillo norte/);
  assert.match(html, /Sin estante asociado/);
  assert.doesNotMatch(html, /Nuevo producto|Probar guía con luz/);
  assert.equal(h.find(node => node.props.accessibilityLabel === 'Ver ubicación de Café molido'), undefined);
  h.labelled('Ver ubicación de Leche entera').props.onPress();
  assert.deepEqual(h.navigation.at(-1), ['map-published', {
    branchId: 'shop-a', shelfId: 'shelf-a', back: 'products',
    returnParams: { branchId: 'shop-a', search: 'leche', category: 'Lácteos', page: 2 },
  }]);
  assert.deepEqual(created, []);
  const returned = harness(h.navigation.at(-1)[1].returnParams);
  returned.render();
  assert.deepEqual(catalogCalls.at(-1), { accessToken: 'test', branchId: 'shop-a', q: 'leche', category: 'Lácteos', page: 2 });
  assert.equal(returned.field('Buscar productos').props.value, 'leche');
});

test('volver desde otra sucursal no restaura filtros/página de la anterior', () => {
  reset();
  const h = harness({ branchId: 'otra-tienda', search: 'viejo', category: 'Bebidas', page: 4 });
  h.render();
  assert.deepEqual(catalogCalls.at(-1), { accessToken: 'test', branchId: 'shop-a', q: '', category: '', page: 1 });
});
