import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseSalePrice, salePriceLabel } from '../src/utils/productForm.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const cache = new Map();
const flush = () => new Promise(done => setImmediate(done));
const stamp = '2026-12-07T12:00:00.123456+00:00';
const supplier = { id: 's1', name: 'Proveedor real', active: true };
const detail = { id: 'p1', sku: 'SKU-1', name: 'Leche', sale_price: 12.34, updated_at: stamp, suppliers: [supplier] };

function harness(options = {}) {
  const values = [], effects = [], queued = [], modules = new Map(), calls = [], saved = [], busy = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial;
      return [values[i], value => { values[i] = typeof value === 'function' ? value(values[i]) : value; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = { current: initial };
      return values[i];
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!effects[i] || deps.some((value, n) => value !== effects[i].deps[n])) {
        queued.push(() => { effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: callback() }; });
      }
    },
  };
  const wrap = ({ children }) => React.createElement('div', null, children);
  const native = {
    StyleSheet: { create: value => value, hairlineWidth: 1 },
    View: wrap, Text: ({ children }) => React.createElement('span', null, children),
    Pressable: ({ children, onPress, disabled, accessibilityLabel }) =>
      React.createElement('button', { disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
    TextInput: ({ accessibilityLabel, value, editable }) =>
      React.createElement('input', { 'aria-label': accessibilityLabel, value, readOnly: true, disabled: editable === false }),
  };
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename); modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return native;
      if (id.endsWith('/services/peopleService')) return { peopleService: { listSuppliers: async args => {
        calls.push(['suppliers', args]); return options.suppliers ? options.suppliers() : { items: [supplier] };
      } } };
      if (id.endsWith('/services/productService')) return {
        getCatalogProduct: async (...args) => { calls.push(['detail', ...args]); return options.detail ? options.detail() : detail; },
        updateCatalogProduct: async (...args) => { calls.push(['update', ...args]); return options.update ? options.update(...args) : { ...detail, ...args[3] }; },
      };
      if (id.endsWith('/utils/errorMessages')) return { describeError: failure => ({ message: failure.message }) };
      if (id.endsWith('/components/layout')) return {};
      if (id.endsWith('/components/account')) return { AccountIcon: () => null };
      if (id.endsWith('/components/BranchSwitcher') || id.endsWith('/components/ArrowUpRight') || id.endsWith('/components/ChevronDownIcon')) return { __esModule: true, default: () => null };
      if (id.endsWith('/components/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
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
  const Editor = load(resolve(root, 'screens/devices/ProductEditor.js')).default;
  function render() {
    cursor = 0;
    const tree = Editor({
      productId: options.productId, branchId: 'b1', accessToken: 'token',
      mutate: async (...args) => { calls.push(['create', ...args]); return options.create ? options.create(...args) : { id: 'new', name: args[1].name }; },
      onSaved: value => saved.push(value), onBusy: value => busy.push(value), onCancel: () => calls.push(['cancel']),
    });
    queued.splice(0).forEach(effect => effect());
    return tree;
  }
  function find(predicate, node = render()) {
    if (Array.isArray(node)) {
      for (const child of node) { const found = find(predicate, child); if (found) return found; }
      return null;
    }
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (typeof node.type === 'function') return find(predicate, node.type(node.props));
    for (const child of React.Children.toArray(node.props.children)) {
      const found = find(predicate, child); if (found) return found;
    }
    return null;
  }
  return {
    calls, saved, busy, render, find, html: () => renderToStaticMarkup(render()),
    async settle() { for (let i = 0; i < 4; i++) { render(); await flush(); } },
    field(label) {
      const node = find(node => node.props.label === label && node.props.onChangeText);
      assert.ok(node, `Falta campo ${label}`); return node.props;
    },
    action(label) {
      const node = find(node => node.props.onPress && (node.props.children === label || node.props.accessibilityLabel === label));
      assert.ok(node, `Falta acción ${label}`); return node.props;
    },
    cleanup() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

test('precio obligatorio distingue vacío de cero, admite coma y rechaza valores inválidos', () => {
  for (const value of ['', ' ', null, '-1', 'NaN', 'Infinity', '1e3', '1.12345', '100000000', '12foo', '1,234.50']) assert.equal(parseSalePrice(value), null, String(value));
  assert.equal(parseSalePrice(' 19,95 '), '19.95');
  assert.equal(parseSalePrice('0'), '0');
  assert.equal(salePriceLabel(null), 'Precio sin informar');
  assert.equal(salePriceLabel(0), '$0.00');
});

test('alta valida al guardar, no antes, y no envía nombre/SKU sin precio', async t => {
  const h = harness(); t.after(h.cleanup); await h.settle();
  assert.doesNotMatch(h.html(), /Escribe un nombre|Escribe un SKU|Escribe un precio/);
  h.field('Nombre del producto').onChangeText(' Pan ');
  h.field('SKU').onChangeText(' SKU-9 ');
  await h.action('Guardar producto').onPress(); await h.settle();
  assert.match(h.html(), /Escribe un precio de venta válido/);
  assert.equal(h.calls.filter(call => call[0] === 'create').length, 0);
  h.field('Precio de venta').onChangeText('19,95');
  await h.action('Guardar producto').onPress(); await h.settle();
  assert.deepEqual(h.calls.find(call => call[0] === 'create'), ['create', 'createProduct',
    { name: 'Pan', sku: 'SKU-9', salePrice: '19.95', supplierIds: [] }]);
  assert.equal(h.saved.length, 1);
});

test('selector carga proveedores reales y envía solo el elegido', async t => {
  const h = harness(); t.after(h.cleanup); await h.settle();
  h.field('Nombre del producto').onChangeText('Pan'); h.field('SKU').onChangeText('P'); h.field('Precio de venta').onChangeText('0');
  h.action('Elegir proveedor').onPress();
  assert.equal(h.action('Proveedor real').accessibilityRole, 'radio');
  h.action('Proveedor real').onPress(); await h.settle();
  assert.equal(h.action('Proveedor real').accessibilityState.checked, true);
  await h.action('Guardar producto').onPress();
  assert.deepEqual(h.calls.find(call => call[0] === 'create')[2].supplierIds, ['s1']);
});

test('elegir otro proveedor reemplaza al anterior en vez de acumularlo', async t => {
  const second = { id: 's2', name: 'Otro proveedor', active: true };
  const h = harness({ suppliers: () => ({ items: [supplier, second] }) });
  t.after(h.cleanup); await h.settle();
  h.field('Nombre del producto').onChangeText('Pan'); h.field('SKU').onChangeText('P'); h.field('Precio de venta').onChangeText('0');
  h.action('Elegir proveedor').onPress();
  h.action('Proveedor real').onPress();
  h.action('Otro proveedor').onPress(); await h.settle();
  assert.equal(h.action('Proveedor real').accessibilityState.checked, false);
  assert.equal(h.action('Otro proveedor').accessibilityState.checked, true);
  await h.action('Guardar producto').onPress();
  assert.deepEqual(h.calls.find(call => call[0] === 'create')[2].supplierIds, ['s2']);
});

test('sin proveedores sigue siendo opcional, sin datos de muestra', async t => {
  const h = harness({ suppliers: () => ({ items: [] }) }); t.after(h.cleanup); await h.settle();
  h.action('Elegir proveedor').onPress();
  assert.match(h.html(), /No hay proveedores registrados/);
  assert.doesNotMatch(h.html(), /Proveedor real/);
});

test('editar precarga precio/asociaciones y conserva timestamp completo al guardar', async t => {
  const h = harness({ productId: 'p1' }); t.after(h.cleanup); await h.settle();
  assert.equal(h.field('Precio de venta').value, '12.34');
  assert.equal(h.action('Guardar cambios').disabled, true);
  h.field('Precio de venta').onChangeText('15.4321');
  await h.action('Guardar cambios').onPress();
  assert.deepEqual(h.calls.find(call => call[0] === 'update'), ['update', 'token', 'b1', 'p1',
    { name: 'Leche', sku: 'SKU-1', sale_price: '15.4321', supplier_ids: ['s1'], expected_updated_at: stamp }]);
});

test('quitar proveedor es explícito y las asociaciones inactivas no desaparecen al editar', async t => {
  const h = harness({ productId: 'p1', detail: () => ({ ...detail, suppliers: [{ ...supplier, active: false }] }), suppliers: () => ({ items: [] }) });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /Proveedor real \(inactivo\)/);
  h.action('Elegir proveedor').onPress();
  h.action('Proveedor real').onPress();
  await h.action('Guardar cambios').onPress();
  assert.deepEqual(h.calls.find(call => call[0] === 'update')[4].supplier_ids, []);
});

test('producto con varios proveedores antiguos pide elegir uno antes de guardar', async t => {
  const h = harness({ productId: 'p1', detail: () => ({ ...detail,
    suppliers: [supplier, { id: 's2', name: 'Otro proveedor', active: true }] }) });
  t.after(h.cleanup); await h.settle();
  h.field('Precio de venta').onChangeText('20');
  await h.action('Guardar cambios').onPress();
  assert.match(h.html(), /más de un proveedor/);
  assert.equal(h.calls.some(call => call[0] === 'update'), false);
});

test('fallo al guardar conserva borrador y permite reintentar sin éxito falso', async t => {
  let fails = true;
  const h = harness({ productId: 'p1', update: () => { if (fails) throw new Error('El producto cambió. Vuelve a abrirlo.'); return { ...detail, sale_price: 22 }; } });
  t.after(h.cleanup); await h.settle();
  h.field('Precio de venta').onChangeText('22');
  await h.action('Guardar cambios').onPress();
  assert.match(h.html(), /No se pudo guardar/);
  assert.equal(h.field('Precio de venta').value, '22');
  assert.equal(h.saved.length, 0);
  fails = false; await h.action('Guardar cambios').onPress();
  assert.equal(h.saved.length, 1);
});

test('fallo del listado de proveedores se recupera sin borrar el precio escrito', async t => {
  let fails = true;
  const h = harness({ suppliers: () => { if (fails) throw new Error('failed'); return { items: [supplier] }; } });
  t.after(h.cleanup); await h.settle();
  h.field('Precio de venta').onChangeText('22');
  h.action('Elegir proveedor').onPress();
  assert.match(h.html(), /No pudimos cargar los proveedores/);
  fails = false; h.action('Reintentar proveedores').onPress(); await h.settle();
  assert.equal(h.field('Precio de venta').value, '22');
  assert.ok(h.action('Proveedor real'));
});

test('fallo del detalle no ofrece formulario vacío ni permite sobreescribir asociaciones', async t => {
  const h = harness({ productId: 'p1', detail: () => { throw new Error('failure'); } });
  t.after(h.cleanup); await h.settle();
  assert.match(h.html(), /No pudimos cargar el producto/);
  assert.equal(h.find(node => node.props.children === 'Guardar cambios'), null);
});

test('doble guardado produce una sola solicitud y no confirma después de desmontar', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const h = harness({ productId: 'p1', update: () => pending }); await h.settle();
  h.field('Precio de venta').onChangeText('22');
  const action = h.action('Guardar cambios');
  const first = action.onPress(); action.onPress();
  assert.equal(h.calls.filter(call => call[0] === 'update').length, 1);
  h.cleanup(); resolve(detail); await first;
  assert.equal(h.saved.length, 0);
});
