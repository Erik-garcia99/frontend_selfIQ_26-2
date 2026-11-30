// Interacciones simuladas. No certifican SQL real ni aceptación táctil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { associateMapShelf, linksForElements } from '../src/utils/mapLinks.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const wrap = ({ children }) => React.createElement('div', null, children);
const ui = {
  Info: ({ title, children }) => React.createElement('section', null, title, children),
  Primary: ({ children }) => React.createElement('button', null, children),
};
const Preview = () => React.createElement('div', null, 'Croquis');
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness(path, props, replacements, exportName = 'default') {
  const values = [], effects = [], pending = [], listeners = new Set();
  let cursor = 0;
  const hooks = {
    ...React,
    useState(initial) {
      const key = cursor++;
      if (!(key in values)) values[key] = typeof initial === 'function' ? initial() : initial;
      return [values[key], next => { values[key] = typeof next === 'function' ? next(values[key]) : next; }];
    },
    useEffect(callback, deps) {
      const key = cursor++, previous = effects[key];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i])))
        pending.push(() => { previous?.cleanup?.(); effects[key] = { deps, cleanup: callback() }; });
    },
  };
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
  const modules = {
    react: hooks,
    'react-native': { View: wrap, Text: wrap, ActivityIndicator: wrap,
      AppState: { addEventListener: (_event, handler) => {
        listeners.add(handler); return { remove: () => listeners.delete(handler) };
      } } },
    '../layout': ui,
    '../../theme/colors': { colors: {} },
    './MapViewport': Preview,
    ...replacements,
  };
  mod.require = id => id in modules ? modules[id] : require(id);
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  mod._compile(code, filename);
  return {
    props, listeners,
    render() {
      cursor = 0; const tree = mod.exports[exportName](props);
      while (pending.length) pending.shift()();
      return tree;
    },
    resume() { listeners.forEach(handler => handler('active')); },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

function find(tree, type, predicate = () => true) {
  if (!tree || typeof tree !== 'object') return null;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  for (const child of React.Children.toArray(tree.props?.children)) {
    const found = find(child, type, predicate);
    if (found) return found;
  }
  return null;
}
const button = (screen, text) => find(screen.render(), ui.Primary,
  props => React.Children.toArray(props.children).join('') === text);
const html = screen => renderToStaticMarkup(screen.render());
const document = { schema_version: 1, width: 100, height: 80, elements: [
  { id: 'figure', kind: 'rectangle', x: 20, y: 20, width: 20, height: 10 },
] };
const published = { version: 1, document, status: 'published',
  links: [{ element_id: 'figure', shelf_id: 'shelf', shelf_name: 'Estante A' }] };

test('vínculos se conservan solo para figuras existentes y no duplican un estante', () => {
  const links = associateMapShelf([], 'figure', 'shelf');
  assert.throws(() => associateMapShelf(links, 'another', 'shelf'), /ya está colocado/);
  assert.deepEqual(linksForElements(links, []), []);
  assert.deepEqual(linksForElements(links, document.elements), links);
  assert.deepEqual(associateMapShelf(links, 'figure', null), []);
  assert.deepEqual(links, [{ element_id: 'figure', shelf_id: 'shelf' }]);
});

test('lector muestra solo el publicado, admite seleccionar estante y no ofrece callbacks de edición', async () => {
  const screen = harness('../src/components/maps/PublishedMap.js',
    { branchId: 'branch', accessToken: 'token', highlightedShelfId: 'shelf' },
    { '../../services/mapService': { mapService: { readPublished: async () => published } } },
    'PublishedMapContent');
  screen.render(); await tick();
  const viewport = find(screen.render(), Preview);
  assert.deepEqual(viewport.document, document);
  assert.equal(viewport.selectedElementId, 'figure');
  assert.equal(viewport.onMoveElement, undefined);
  assert.equal(viewport.onAddElement, undefined);
  assert.equal(viewport.onResizeElement, undefined);
  assert.match(html(screen), /Estante A/);
  button(screen, 'Estante A').onPress();
  assert.equal(find(screen.render(), Preview).selectedElementId, 'figure');
  screen.unmount();
  assert.equal(screen.listeners.size, 0);
});

test('lector distingue mapa inexistente, error y estantes retirados sin inventar ubicaciones', async () => {
  let result = { version: 0, document: null, links: [], status: 'missing' };
  const screen = harness('../src/components/maps/PublishedMap.js', { branchId: 'branch', accessToken: 'token' },
    { '../../services/mapService': { mapService: { readPublished: async () => {
      if (result instanceof Error) throw result;
      return result;
    } } } }, 'PublishedMapContent');
  screen.render(); await tick();
  assert.match(html(screen), /todavía no tiene un mapa publicado/);
  assert.equal(find(screen.render(), Preview), null);
  result = { ...published, links: [], status: 'needs_update', unavailable_element_ids: ['figure'] };
  button(screen, 'Actualizar mapa publicado').onPress();
  screen.render(); await tick();
  assert.match(html(screen), /necesita actualización/);
  assert.deepEqual(find(screen.render(), Preview).document, document);
  assert.equal(button(screen, 'Estante A'), null);
  result = new Error('Sin conexión');
  button(screen, 'Actualizar mapa publicado').onPress();
  screen.render(); await tick();
  assert.match(html(screen), /Sin conexión/);
  assert.equal(find(screen.render(), Preview), null);
  screen.unmount();
});

test('lector actualiza al volver a la app y descarta respuestas tras desmontar', async () => {
  let reads = 0, finish;
  const screen = harness('../src/components/maps/PublishedMap.js', { branchId: 'branch', accessToken: 'token' },
    { '../../services/mapService': { mapService: { readPublished: () => {
      reads++;
      return reads === 1 ? Promise.resolve(published) : new Promise(resolve => { finish = resolve; });
    } } } }, 'PublishedMapContent');
  screen.render(); await tick();
  screen.resume(); screen.render();
  assert.equal(reads, 2);
  screen.unmount();
  finish({ ...published, version: 99 });
  await tick();
  assert.doesNotMatch(html(screen), /99/);
});

test('asociador consulta lista y un único detalle bajo demanda, reconoce productos/cámara/luces y no escribe hardware', async () => {
  const reads = [], assignments = [];
  const shelf = { id: 'shelf', name: 'Estante A', productCount: 1, lightCount: 1, cameraName: 'Cámara A' };
  const screen = harness('../src/components/maps/MapAssociations.js', {
    branchId: 'branch', accessToken: 'token', elements: document.elements, links: [], selectedId: 'figure',
    onAssign: id => assignments.push(id), onOpenShelves() {},
  }, { '../../services/deviceAdapter': { deviceAdapter: {
    listShelves: async () => { reads.push('list'); return [shelf]; },
    readShelf: async () => {
      reads.push('detail'); return { ...shelf, products: [{ name: 'Arroz' }],
        lights: [{ name: 'Luz A', products: [{ name: 'Arroz' }] }] };
    },
  } } });
  screen.render(); await tick();
  assert.deepEqual(reads, ['list']);
  button(screen, 'Revisar Estante A').onPress();
  screen.render(); await tick();
  assert.match(html(screen), /Arroz/);
  assert.match(html(screen), /Cámara A/);
  assert.match(html(screen), /Luz A/);
  button(screen, 'Revisar Estante A').onPress();
  assert.deepEqual(reads, ['list', 'detail']);
  button(screen, 'Asociar este estante a la figura').onPress();
  assert.deepEqual(assignments, ['shelf']);
  screen.unmount();
});

test('asociador advierte referencias retiradas y no permite elegir un estante ya colocado', async () => {
  const screen = harness('../src/components/maps/MapAssociations.js', {
    branchId: 'branch', accessToken: 'token', selectedId: 'figure',
    elements: [...document.elements, { ...document.elements[0], id: 'other', label: 'Otra figura' }],
    links: [{ element_id: 'figure', shelf_id: 'removed' }, { element_id: 'other', shelf_id: 'shelf' }],
    onAssign() {}, onOpenShelves() {},
  }, { '../../services/deviceAdapter': { deviceAdapter: { listShelves: async () =>
    [{ id: 'shelf', name: 'Estante A', productCount: 0, lightCount: 0 }] } } });
  screen.render(); await tick();
  assert.match(html(screen), /Asociación no disponible/);
  assert.match(html(screen), /Ya colocado en Otra figura/);
  assert.equal(button(screen, 'Revisar Estante A'), null);
  assert.notEqual(button(screen, 'Dejar figura sin estante'), null);
  screen.unmount();
});
