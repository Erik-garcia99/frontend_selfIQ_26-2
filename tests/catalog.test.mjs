import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');

let calls = [];
let productsResponse = {};
let categoriesResponse = {};
let failure = null;
let hooks = null;

function load() {
  const filename = fileURLToPath(new URL('../src/utils/useCatalog.js', import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return hooks ? { ...React, ...hooks } : React;
    if (id === '../services/customerService') return {
      getCustomerProducts: async (...args) => { calls.push(args); if (failure) throw failure; return productsResponse; },
      getCustomerCategories: async () => { if (failure) throw failure; return categoriesResponse; },
    };
    if (id === './errorMessages') return { describeError: () => ({ message: 'No pudimos cargar el catálogo.' }) };
    return require(id);
  };
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  mod._compile(code, filename);
  return mod.exports;
}

const settle = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const values = [], effects = [];
  let cursor = 0;
  hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], next => {
        values[index] = typeof next === 'function' ? next(values[index]) : next;
      }];
    },
    useEffect(fn) { effects.push(fn); },
    useCallback(fn) { return fn; },
  };
  let mod;
  try { mod = load(); } finally { hooks = null; }
  function invoke(props) {
    cursor = 0;
    return mod.useCatalog(props);
  }
  async function run() {
    await effects.at(-1)();
    await settle();
    return invoke(lastProps);
  }
  let lastProps;
  return {
    invoke: props => { lastProps = props; return invoke(props); },
    run,
  };
}

function reset() {
  calls = [];
  failure = null;
  productsResponse = {
    items: [{ id: 'p1', name: 'Leche entera', sku: 'SKU-1', category: 'Lácteos', is_active: true }],
    total: 15, page: 2, page_size: 7, total_pages: 3,
  };
  categoriesResponse = { categories: ['Lácteos', 'Bebidas'] };
}

test('el catálogo pide siete productos por página con búsqueda, categoría y página reales', async () => {
  reset();
  const h = harness();
  h.invoke({ accessToken: 'token', branchId: 'shop-a', q: 'cafe', category: 'Bebidas', page: 2 });
  const state = await h.run();

  assert.deepEqual(calls[0], ['token', 'shop-a', { q: 'cafe', category: 'Bebidas', page: 2, pageSize: 7 }]);
  assert.equal(state.loading, false);
  assert.equal(state.error, '');
  assert.deepEqual(state.items, [{ id: 'p1', name: 'Leche entera', sku: 'SKU-1', active: true, category: 'Lácteos',
    salePrice: null, shelfId: null, shelfName: '', location: '' }]);
  assert.equal(state.total, 15);
  assert.equal(state.totalPages, 3);
  assert.deepEqual(state.categories, ['Lácteos', 'Bebidas']);
  assert.equal(typeof state.reload, 'function');
});

test('sin sucursal no consulta y no finge un catálogo vacío', async () => {
  reset();
  const h = harness();
  h.invoke({ accessToken: 'token', branchId: '', q: '', category: '', page: 1 });
  const state = await h.run();
  assert.equal(calls.length, 0);
  assert.equal(state.loading, false);
  assert.deepEqual(state.items, []);
});

test('un fallo conserva un mensaje humano y nunca muestra datos como éxito', async () => {
  reset();
  failure = new Error('Error HTTP 500');
  const h = harness();
  h.invoke({ accessToken: 'token', branchId: 'shop-a', q: '', category: '', page: 1 });
  const state = await h.run();
  assert.equal(state.error, 'No pudimos cargar el catálogo.');
  assert.deepEqual(state.items, []);
  assert.equal(state.total, 0);
});

test('catálogo del personal conserva asociación real de estante y ubicación sin nuevas consultas', async () => {
  reset();
  productsResponse.items[0] = { ...productsResponse.items[0], shelf_id: 'shelf-a',
    shelf_name: 'Refrigerados', location_label: 'Pasillo norte' };
  const h = harness();
  h.invoke({ accessToken: 'token', branchId: 'shop-a' });
  const state = await h.run();
  assert.equal(state.items[0].shelfId, 'shelf-a');
  assert.equal(state.items[0].shelfName, 'Refrigerados');
  assert.equal(state.items[0].location, 'Pasillo norte');
  assert.equal(calls.length, 1);
});
