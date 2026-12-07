import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as promotionModel from '../src/utils/promotionModel.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');

const catalogItems = [
  { id: 'p-1', name: 'Leche entera', sku: 'L-1', active: true },
  { id: 'p-2', name: 'Café molido', sku: 'C-2', active: true },
];

let role = 'owner';
let listState = {};
let listCalls = [];
let reloads = 0;
let catalogState = {};
let serviceCalls = [];
let serviceHandler = async () => ({ id: 'pr-new' });
let hooks = null;

function promotion(overrides = {}) {
  return {
    id: 'pr-1', product_id: 'p-1', product_name: 'Leche entera', product_sku: 'L-1',
    kind: 'descuento', kind_label: 'Descuento', status: 'draft', version: 2,
    starts_at: '2026-12-10T09:00:00-08:00', ends_at: '2026-12-20T18:00:00-08:00',
    message: 'Hoy la leche tiene descuento.', conditions: { promotion_price: 12 },
    created_by_name: 'Ana', ...overrides,
  };
}

const service = {
  createPromotion: (...args) => { serviceCalls.push(['create', ...args]); return serviceHandler('create', args); },
  updatePromotion: (...args) => { serviceCalls.push(['update', ...args]); return serviceHandler('update', args); },
  publishPromotion: (...args) => { serviceCalls.push(['publish', ...args]); return serviceHandler('publish', args); },
  cancelPromotion: (...args) => { serviceCalls.push(['cancel', ...args]); return serviceHandler('cancel', args); },
};

function reset() {
  role = 'owner';
  listCalls = [];
  reloads = 0;
  serviceCalls = [];
  serviceHandler = async () => ({ id: 'pr-new' });
  listState = {
    loading: false, error: '', total: 2, totalPages: 1,
    items: [promotion(), promotion({
      id: 'pr-2', product_id: 'p-2', product_name: 'Café molido', kind: 'otro',
      kind_label: 'Otra', status: 'published', message: 'Promoción del café',
      conditions: {}, created_by_name: 'Luis',
    })],
  };
  catalogState = {
    loading: false, error: '', items: catalogItems, total: 2, totalPages: 1, categories: [],
  };
}

const skipped = [
  'placeholderTextColor', 'autoCapitalize', 'editable', 'onChangeText', 'multiline',
  'maxLength', 'keyboardType', 'scrollEnabled', 'keyboardShouldPersistTaps',
  'animationType', 'transparent', 'onRequestClose', 'contentContainerStyle',
  'accessibilityViewIsModal', 'keyboardDismissMode', 'keyboardVerticalOffset',
];
const domProps = props => Object.fromEntries(Object.entries(props)
  .filter(([key]) => (!key.startsWith('accessibility') || key === 'accessibilityLabel') && !skipped.includes(key))
  .map(([key, value]) => key === 'accessibilityLabel' ? ['aria-label', value] : [key, value]));
const rn = {
  StyleSheet: { create: styles => styles, hairlineWidth: 1 },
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

function load(name, all = false) {
  const filename = fileURLToPath(new URL(`../src/screens/promotions/${name}.js`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === './PromotionsUI') return load('PromotionsUI', true);
    if (id === '../../theme/promotions') return load('../../theme/promotions', true);
    if (id === '../../theme/shelves') return load('../../theme/shelves', true);
    if (id === '../../theme/home' || id === './home') return load('../../theme/home', true);
    if (id === '../../components/layout') return { BottomNav: () => React.createElement('nav', null, 'Inicio · Tienda · Alertas · Cuenta') };
    if (id === '../../components/account') return { AccountIcon: () => null };
    if (id === '../../components/BranchSwitcher') return { __esModule: true, default: () => React.createElement('button', null, 'Cambiar tienda') };
    if (id === '../../components/DetailsIcon') return { __esModule: true, default: () => React.createElement('svg', { 'data-details': true }) };
    if (id === '../../components/safeArea') return { useSafeInsets: () => ({ bottom: 0, top: 0 }) };
    if (id === '../../context/DeviceContext') return { useDevices: () => ({ branchId: 'shop-a' }) };
    if (id === '../../context/AuthContext') return { useAuth: () => ({ user: { role }, accessToken: 'test' }) };
    if (id === '../../utils/validation') return { canManagePromotions: user => user.role !== 'employee' };
    if (id === '../../utils/usePromotions') return {
      usePromotions: args => {
        listCalls.push(args);
        return { ...listState, reload: () => { reloads += 1; } };
      },
    };
    if (id === '../../utils/useCatalog') return { useCatalog: () => catalogState };
    if (id === '../../utils/useDebouncedValue') return { useDebouncedValue: value => value };
    if (id === '../../utils/errorMessages') return { describeError: error => ({ message: error.message }) };
    if (id === '../../services/promotionService') return service;
    if (id === '../../utils/promotionModel') return promotionModel;
    if (id === 'react') return hooks ? { ...React, ...hooks } : React;
    if (id === 'react-native') return rn;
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

const settle = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const values = [], destinations = [];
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
  try { components = load('PromotionsScreen', true); } finally { hooks = null; }
  function render() {
    cursor = 0;
    return components.PromotionsWorkspace({ go: route => destinations.push(route) });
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
  function text(label) {
    return find(node => node.props.children === label);
  }
  return { render, find, button, labelled, field, text, destinations };
}

test('la lista usa datos reales, el marco compartido y el permiso de promociones', () => {
  reset();
  const markup = renderToStaticMarkup(harness().render());
  for (const label of ['Promociones', 'Volver a Tienda', 'Cambiar tienda',
    'Inicio · Tienda · Alertas · Cuenta', 'Vigentes', 'Borradores', 'Publicadas', 'Canceladas',
    'Leche entera', 'Borrador', 'Café molido', 'Publicada', '2 promociones', 'Nueva promoción']) {
    assert.ok(markup.includes(label), label);
  }
  assert.ok(!markup.includes('undefined'));
  assert.deepEqual(listCalls[0], { accessToken: 'test', branchId: 'shop-a', q: '', status: '', page: 1 });
});

test('carga, error y lista vacía son estados distintos', () => {
  reset();
  listState = { ...listState, loading: true };
  let markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('Cargando promociones'));
  assert.ok(!markup.includes('Leche entera'));

  reset();
  listState = { ...listState, error: 'Error HTTP 500' };
  markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('No pudimos cargar las promociones'));
  assert.ok(markup.includes('Reintentar'));
  assert.ok(!markup.includes('Error HTTP 500'));
  assert.ok(!markup.includes('Leche entera'));

  reset();
  listState = { ...listState, items: [], total: 0 };
  markup = renderToStaticMarkup(harness().render());
  assert.ok(markup.includes('No hay promociones vigentes'));
  assert.ok(!markup.includes('0 promociones'));
});

test('los filtros y la búsqueda vuelven a la primera página', () => {
  reset();
  const h = harness();
  h.render();
  h.labelled('Borradores').props.onPress();
  h.render();
  assert.equal(listCalls.at(-1).status, 'draft');
  assert.equal(listCalls.at(-1).page, 1);
  h.field('Buscar promociones').props.onChangeText('café');
  h.render();
  assert.equal(listCalls.at(-1).q, 'café');
  assert.equal(listCalls.at(-1).page, 1);
});

test('sin permiso no hay alta y la fila expandida es solo lectura', () => {
  reset();
  role = 'employee';
  const h = harness();
  let markup = renderToStaticMarkup(h.render());
  assert.ok(!markup.includes('Nueva promoción'));
  h.labelled('Leche entera, Borrador').props.onPress();
  markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Solo lectura'));
  assert.ok(!markup.includes('Publicar'));
});

test('crear exige los campos, elige producto y confirma solo tras la respuesta', async () => {
  reset();
  const h = harness();
  h.button('Nueva promoción').props.onPress();
  assert.ok(renderToStaticMarkup(h.render()).includes('Guardar borrador'));

  h.button('Guardar borrador').props.onPress();
  await settle();
  assert.equal(serviceCalls.length, 0);

  h.labelled('Elegir Leche entera').props.onPress();
  h.field('Precio promocional').props.onChangeText('10');
  h.field('Mensaje para el cliente').props.onChangeText('  Lleva 2 y paga 1  ');
  h.button('Guardar borrador').props.onPress();
  await settle();

  assert.equal(serviceCalls[0][0], 'create');
  const [, token, branch, payload] = serviceCalls[0];
  assert.equal(token, 'test');
  assert.equal(branch, 'shop-a');
  assert.equal(payload.product_id, 'p-1');
  assert.equal(payload.kind, 'descuento');
  assert.equal(payload.message, 'Lleva 2 y paga 1');
  assert.deepEqual(payload.conditions, { promotion_price: 10 });
  assert.match(payload.starts_at, /T\d{2}:\d{2}:00[+-]\d{2}:\d{2}$/);
  assert.equal(reloads, 1);
  const markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Promoción creada'));
  assert.ok(!markup.includes('Guardar borrador'));
});

test('un fallo al guardar conserva el formulario y lo escrito', async () => {
  reset();
  serviceHandler = async () => { throw new Error('sin conexión con el servidor'); };
  const h = harness();
  h.button('Nueva promoción').props.onPress();
  h.labelled('Elegir Leche entera').props.onPress();
  h.field('Precio promocional').props.onChangeText('8');
  h.field('Mensaje para el cliente').props.onChangeText('Oferta');
  h.button('Guardar borrador').props.onPress();
  await settle();

  const markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('No se pudo guardar'));
  assert.ok(markup.includes('sin conexión con el servidor'));
  assert.equal(h.field('Mensaje para el cliente').props.value, 'Oferta');
  assert.equal(reloads, 0);
});

test('publicar y cancelar piden confirmación y usan el endpoint real', async () => {
  reset();
  const h = harness();
  h.labelled('Leche entera, Borrador').props.onPress();
  h.button('Publicar').props.onPress();
  assert.ok(renderToStaticMarkup(h.render()).includes('¿Publicar esta promoción?'));
  assert.equal(serviceCalls.length, 0, 'No se envía antes de confirmar');

  h.button('Sí, publicar').props.onPress();
  await settle();
  assert.deepEqual(serviceCalls[0], ['publish', 'test', 'shop-a', 'pr-1']);
  assert.ok(renderToStaticMarkup(h.render()).includes('Promoción publicada'));
  assert.equal(reloads, 1);

  reset();
  const second = harness();
  second.labelled('Leche entera, Borrador').props.onPress();
  second.button('Cancelar').props.onPress();
  second.button('Sí, cancelar').props.onPress();
  await settle();
  assert.deepEqual(serviceCalls[0], ['cancel', 'test', 'shop-a', 'pr-1']);
  assert.ok(renderToStaticMarkup(second.render()).includes('Promoción cancelada'));
});

test('editar reutiliza el formulario y envía la versión leída', async () => {
  reset();
  const h = harness();
  h.labelled('Leche entera, Borrador').props.onPress();
  h.button('Editar').props.onPress();
  assert.ok(renderToStaticMarkup(h.render()).includes('Editar promoción'));
  h.field('Mensaje para el cliente').props.onChangeText('Mensaje corregido');
  h.button('Guardar cambios').props.onPress();
  await settle();

  assert.equal(serviceCalls[0][0], 'update');
  const [, token, branch, id, payload] = serviceCalls[0];
  assert.equal(token, 'test');
  assert.equal(branch, 'shop-a');
  assert.equal(id, 'pr-1');
  assert.equal(payload.version, 2);
  assert.equal(payload.message, 'Mensaje corregido');
  assert.equal(reloads, 1);
});
