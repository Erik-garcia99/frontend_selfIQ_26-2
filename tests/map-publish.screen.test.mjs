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
const Touch = ({ children, disabled }) => React.createElement('button', { disabled }, children);
const Input = ({ value }) => React.createElement('input', { value, readOnly: true });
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
    'react-native': { View: wrap, KeyboardAvoidingView: wrap, Text: wrap, ActivityIndicator: wrap,
      Modal: wrap, ScrollView: wrap, Pressable: Touch, TextInput: Input,
      StyleSheet: { create: styles => styles, absoluteFill: {} },
      AppState: { addEventListener: (_event, handler) => {
        listeners.add(handler); return { remove: () => listeners.delete(handler) };
      } } },
    '../layout': ui,
    '../safeArea': { useSafeInsets: () => ({ top: 24, bottom: 0 }) },
    '../../theme/colors': { colors: {} },
    '../../theme/home': { homeTokens: {} },
    '../../services/deviceAdapter': { deviceAdapter: {
      listShelves: () => assert.fail('Consulta de lista no esperada'),
      readShelf: () => assert.fail('Consulta de contenido no esperada'),
    } },
    './MapViewport': Preview,
    './MapUI': { MapDisclosure: wrap },
    '../../theme/maps': { mapStyles: {} },
    './MapSheet': () => null,
    ...replacements,
  };
  const moduleRequire = createRequire(filename);
  mod.require = id => id in modules ? modules[id] : moduleRequire(id);
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  mod._compile(code, filename);
  return {
    props, listeners, exports: mod.exports,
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
const touch = (screen, label) => find(screen.render(), Touch, props => props.accessibilityLabel === label);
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

test('elegir estante es un solo toque; consultar productos/cámara/luces es opcional y no escribe hardware', async () => {
  const reads = [], assignments = [];
  const shelf = { id: 'shelf', name: 'Estante A', productCount: 1, lightCount: 1, cameraName: 'Cámara A' };
  let closed = 0;
  const screen = harness('../src/components/maps/MapAssociations.js', {
    branchId: 'branch', accessToken: 'token', elements: document.elements, links: [], selectedId: 'figure',
    state: { loading: false, error: '', shelves: [shelf] },
    onAssign: id => assignments.push(id), onOpenShelves() {}, onClose: () => closed++, onRefresh() {},
  }, { '../../services/deviceAdapter': { deviceAdapter: {
    readShelf: async () => {
      reads.push('detail'); return { ...shelf, products: [{ name: 'Arroz' }],
        lights: [{ name: 'Luz A', products: [{ name: 'Arroz' }] }] };
    },
  } } }, 'ShelfPicker');
  screen.render();
  assert.deepEqual(reads, []);
  assert.doesNotMatch(html(screen), /Arroz|Cámara A|Luz A/);
  touch(screen, 'Ver contenido de Estante A').onPress();
  screen.render(); await tick();
  assert.match(html(screen), /Arroz/);
  assert.match(html(screen), /Cámara A/);
  assert.match(html(screen), /Luz A/);
  touch(screen, 'Ver contenido de Estante A').onPress();
  assert.deepEqual(reads, ['detail']);
  touch(screen, 'Elegir Estante A').onPress();
  assert.deepEqual(assignments, ['shelf']);
  assert.equal(closed, 1);
  screen.unmount();
});

test('asociador advierte referencias retiradas y no permite elegir un estante ya colocado', async () => {
  const screen = harness('../src/components/maps/MapAssociations.js', {
    branchId: 'branch', accessToken: 'token', selectedId: 'figure',
    elements: [...document.elements, { ...document.elements[0], id: 'other', label: 'Otra figura' }],
    links: [{ element_id: 'figure', shelf_id: 'removed' }, { element_id: 'other', shelf_id: 'shelf' }],
    onAssign() {}, onOpenShelves() {}, onOpenPicker() {}, onClosePicker() {},
  }, { '../../services/deviceAdapter': { deviceAdapter: { listShelves: async () =>
    [{ id: 'shelf', name: 'Estante A', productCount: 0, lightCount: 0 }] } } });
  screen.render(); await tick();
  assert.match(html(screen), /ya no está disponible/);
  assert.match(html(screen), /asociaciones por corregir/);
  assert.notEqual(button(screen, 'Cambiar estante'), null);
  assert.doesNotMatch(html(screen), /Cámara|Luces|Productos/);
  screen.unmount();
});

test('selector busca por nombre/ubicación sin consultas y señala estantes ya colocados', () => {
  const assignments = [];
  const props = {
    branchId: 'branch', accessToken: 'token', selectedId: 'figure',
    elements: [...document.elements, { ...document.elements[0], id: 'other', label: 'Otra figura' }],
    links: [{ element_id: 'other', shelf_id: 'used' }],
    state: { loading: false, error: '', shelves: [
      { id: 'free', name: 'Refrigeración', location: 'Pasillo norte' },
      { id: 'used', name: 'Estante ocupado', location: 'Entrada' },
    ] },
    onAssign: id => assignments.push(id), onClose() {}, onOpenShelves() {}, onRefresh() {},
  };
  const screen = harness('../src/components/maps/MapAssociations.js', props, {}, 'ShelfPicker');
  assert.match(html(screen), /Ya está en Otra figura/);
  const used = touch(screen, 'Elegir Estante ocupado');
  assert.equal(used.disabled, true);
  used.onPress();
  assert.deepEqual(assignments, []);
  find(screen.render(), Input).onChangeText('refrigeracion');
  assert.notEqual(touch(screen, 'Elegir Refrigeración'), null);
  assert.equal(touch(screen, 'Elegir Estante ocupado'), null);
  find(screen.render(), Input).onChangeText('norte');
  assert.notEqual(touch(screen, 'Elegir Refrigeración'), null);
  touch(screen, 'Elegir Refrigeración').onPress();
  assert.deepEqual(assignments, ['free']);
  find(screen.render(), Input).onChangeText('inexistente');
  assert.match(html(screen), /No encontramos ese estante/);
  screen.unmount();
});

test('cancelar selector no cambia vínculos; dejar sin estante es explícito y no borra el estante', () => {
  const assignments = [];
  let closed = 0;
  const screen = harness('../src/components/maps/MapAssociations.js', {
    branchId: 'branch', accessToken: 'token', selectedId: 'figure', elements: document.elements,
    links: [{ element_id: 'figure', shelf_id: 'shelf' }],
    state: { loading: false, error: '', shelves: [{ id: 'shelf', name: 'Estante A' }] },
    onAssign: id => assignments.push(id), onClose: () => closed++, onRefresh() {}, onOpenShelves() {},
  }, {}, 'ShelfPicker');
  touch(screen, 'Cerrar selector').onPress();
  assert.equal(closed, 1);
  assert.deepEqual(assignments, []);
  assert.equal(touch(screen, 'Elegir Estante A').accessibilityState.selected, true);
  button(screen, 'Dejar sin estante').onPress();
  assert.deepEqual(assignments, [null]);
  assert.equal(closed, 2);
  screen.props.disabled = true;
  touch(screen, 'Elegir Estante A').onPress();
  button(screen, 'Dejar sin estante').onPress();
  assert.deepEqual(assignments, [null]);
  screen.unmount();
});

test('cambiar de figura no vuelve a cargar lista y muestra la asociación existente sin abrir el selector', async () => {
  let reads = 0, opened = null;
  const screen = harness('../src/components/maps/MapAssociations.js', {
    branchId: 'branch', accessToken: 'token', selectedId: 'figure',
    elements: [...document.elements, { ...document.elements[0], id: 'other' }],
    links: [{ element_id: 'figure', shelf_id: 'shelf' }],
    onOpenPicker: id => { opened = id; }, onClosePicker() {}, onAssign() {}, onOpenShelves() {},
  }, { '../../services/deviceAdapter': { deviceAdapter: {
    listShelves: async () => { reads++; return [{ id: 'shelf', name: 'Estante A' }]; },
  } } });
  screen.render(); await tick();
  assert.match(html(screen), /✓ Estante A/);
  button(screen, 'Cambiar estante').onPress();
  assert.equal(opened, 'figure');
  assert.equal(find(screen.render(), screen.exports.ShelfPicker), null);
  screen.props.selectedId = 'other';
  screen.render(); await tick();
  assert.equal(reads, 1);
  assert.match(html(screen), /Todavía sin estante/);
  screen.unmount();
});

test('el mapa publicado abre la ficha del estante sin ofrecer edición', async () => {
  const Sheet = ({ shelfId }) => React.createElement('aside', null, `Ficha ${shelfId}`);
  const screen = harness('../src/components/maps/PublishedMap.js',
    { branchId: 'branch', accessToken: 'token', highlightedShelfId: 'shelf' },
    { '../../services/mapService': { mapService: { readPublished: async () => published } },
      './MapSheet': Sheet }, 'PublishedMapContent');
  screen.render(); await tick();
  assert.equal(find(screen.render(), Preview).onMoveElement, undefined);
  button(screen, 'Ver productos del estante').onPress();
  assert.equal(find(screen.render(), Sheet)?.shelfId, 'shelf');
  assert.match(html(screen), /Ficha shelf/);
  screen.unmount();
});

test('producto con estante no colocado avisa y no resalta otra figura', async () => {
  const unplaced = { ...published, links: [] };
  const screen = harness('../src/components/maps/PublishedMap.js',
    { branchId: 'branch', accessToken: 'token', highlightedShelfId: 'sin-plano' },
    { '../../services/mapService': { mapService: { readPublished: async () => unplaced } } },
    'PublishedMapContent');
  screen.render(); await tick();
  assert.match(html(screen), /Este estante no está en el plano/);
  assert.equal(find(screen.render(), Preview).selectedElementId, null);
  screen.unmount();
});

test('salir del editor a Estantes conserva el estante elegido', () => {
  const source = readFileSync(new URL('../src/screens/maps/MapDraftScreen.js', import.meta.url), 'utf8');
  assert.ok(source.includes("leave('shelves', shelfId ? { shelfId } : undefined)"));
  assert.ok(source.includes('go(next, params)'));
});

test('el selector abre Estantes en ese estante para elegir sus productos', async () => {
  let opened = null;
  const screen = harness('../src/components/maps/MapAssociations.js', {
    branchId: 'branch', accessToken: 'token', selectedId: 'figure', elements: document.elements,
    links: [], state: { loading: false, error: '', shelves: [{ id: 'shelf', name: 'Estante A' }] },
    onAssign() {}, onClose() {}, onRefresh() {}, onOpenShelves: id => { opened = id; },
    onOpenPicker() {}, onClosePicker() {},
  }, { '../../services/deviceAdapter': { deviceAdapter: {
    readShelf: async () => ({ products: [], lights: [], cameraName: null }),
  } } }, 'ShelfPicker');
  screen.render(); await tick();
  assert.equal(touch(screen, 'Elegir productos de este estante'), null);
  touch(screen, 'Ver contenido de Estante A').onPress();
  screen.render(); await tick();
  touch(screen, 'Elegir productos de este estante').onPress();
  assert.equal(opened, 'shelf');
  screen.unmount();
});

test('R15 consulta del personal prioriza plano y mantiene selección/ficha sin capacidades de edición', async () => {
  const Sheet = ({ shelfId }) => React.createElement('aside', null, `Ficha ${shelfId}`);
  const screen = harness('../src/components/maps/PublishedMap.js',
    { branchId: 'branch', accessToken: 'token', appearance: 'staff' },
    { '../../services/mapService': { mapService: { readPublished: async () => published } },
      './MapSheet': Sheet }, 'PublishedMapContent');
  screen.render(); await tick();
  let viewport = find(screen.render(), Preview);
  assert.equal(viewport.mapFirst, true);
  assert.equal(viewport.compact, true);
  assert.equal(viewport.onMoveElement, undefined);
  assert.equal(viewport.onAddElement, undefined);
  assert.equal(viewport.onResizeElement, undefined);
  assert.doesNotMatch(html(screen), /Versión publicada|Información del mapa/);
  viewport.onSelectElement('figure');
  button(screen, 'Ver productos del estante').onPress();
  assert.equal(find(screen.render(), Sheet).shelfId, 'shelf');
  button(screen, 'Cerrar ficha').onPress();
  assert.equal(find(screen.render(), Sheet), null);
  button(screen, 'Estante A').onPress();
  viewport = find(screen.render(), Preview);
  assert.equal(viewport.selectedElementId, 'figure');
  screen.unmount();
});

test('R15 consulta del personal permite reintentar sin mapa ficticio y conserva avisos de estantes retirados', async () => {
  let result = new Error('Sin conexión');
  const screen = harness('../src/components/maps/PublishedMap.js',
    { branchId: 'branch', accessToken: 'token', appearance: 'staff' },
    { '../../services/mapService': { mapService: { readPublished: async () => {
      if (result instanceof Error) throw result;
      return result;
    } } } }, 'PublishedMapContent');
  screen.render(); await tick();
  assert.equal(find(screen.render(), Preview), null);
  assert.match(html(screen), /Sin conexión/);
  result = { ...published, status: 'needs_update', links: [] };
  button(screen, 'Reintentar').onPress();
  screen.render(); await tick();
  const markup = html(screen);
  assert.ok(markup.indexOf('Croquis') < markup.indexOf('necesita actualización'));
  assert.equal(button(screen, 'Estante A'), null);
  result = { version: 0, document: null };
  button(screen, 'Actualizar mapa').onPress();
  screen.render(); await tick();
  assert.equal(find(screen.render(), Preview), null);
  assert.match(html(screen), /todavía no tiene un mapa publicado/);
  screen.unmount();
});

test('el mapa del cliente comparte el plano compacto sin duplicar la lista de estantes', async () => {
  const Sheet = ({ shelfId }) => React.createElement('aside', null, `Ficha ${shelfId}`);
  const screen = harness('../src/components/maps/PublishedMap.js',
    { branchId: 'branch', accessToken: 'token', appearance: 'customer', highlightedShelfId: 'shelf' },
    { '../../services/mapService': { mapService: { readPublished: async () => published } },
      './MapSheet': Sheet }, 'PublishedMapContent');
  screen.render(); await tick();
  const viewport = find(screen.render(), Preview);
  assert.equal(viewport.mapFirst, true);
  assert.equal(viewport.compact, true);
  assert.equal(viewport.selectedElementId, 'figure');
  assert.equal(viewport.onMoveElement, undefined);
  assert.equal(viewport.onAddElement, undefined);
  assert.doesNotMatch(html(screen), /Estantes en el plano/);
  button(screen, 'Ver productos del estante').onPress();
  assert.equal(find(screen.render(), Sheet)?.shelfId, 'shelf');
  screen.unmount();
});

test('el aviso de estante sin colocar habla de la lista que sí tiene el cliente', async () => {
  const screen = harness('../src/components/maps/PublishedMap.js',
    { branchId: 'branch', accessToken: 'token', appearance: 'customer', highlightedShelfId: 'sin-plano' },
    { '../../services/mapService': { mapService: { readPublished: async () => ({ ...published, links: [] }) } } },
    'PublishedMapContent');
  screen.render(); await tick();
  assert.match(html(screen), /Consulta su ubicación en la lista de estantes/);
  assert.doesNotMatch(html(screen), /Consulta su ubicación en Estantes/);
  assert.equal(find(screen.render(), Preview).selectedElementId, null);
  screen.unmount();
});
