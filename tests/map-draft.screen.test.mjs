// Render/hook harness similar to guide.control.test.mjs; no native device here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as model from '../src/utils/mapDraft.js';
import * as editor from '../src/utils/mapEditor.js';
import * as linkModel from '../src/utils/mapLinks.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const wrap = ({ children }) => React.createElement('div', null, children);
const Preview = ({ tools, selectionTools }) => React.createElement('div', null, 'Vista previa del mapa', selectionTools, tools);
const Associations = () => null;
const ui = {
  Screen: wrap,
  Head: ({ title }) => React.createElement('h1', null, title),
  Info: ({ title, children }) => React.createElement('section', null, title, children),
  Primary: ({ children, disabled }) => React.createElement('button', { disabled }, children),
  FieldCard: ({ label, value }) => React.createElement('label', null, label, value),
};
const initial = { branch_id: 'branch', version: 0, document: null };
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness(service) {
  const values = [], effects = [], pending = [], alerts = [], destinations = [];
  let cursor = 0;
  const hooks = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], value => { values[index] = typeof value === 'function' ? value(values[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = { current: initial };
      return values[index];
    },
    useMemo(callback, deps) {
      const index = cursor++;
      const previous = values[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i])))
        values[index] = { deps, value: callback() };
      return values[index].value;
    },
    useEffect(callback, deps) {
      const index = cursor++;
      const previous = effects[index];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
        pending.push(() => {
          previous?.cleanup?.();
          effects[index] = { deps, cleanup: callback() };
        });
      }
    },
  };
  const filename = fileURLToPath(new URL('../src/screens/maps/MapDraftScreen.js', import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return hooks;
    if (id === 'react-native') return {
      Text: wrap, View: wrap, ActivityIndicator: wrap,
      Alert: { alert: (...args) => alerts.push(args) },
      BackHandler: { addEventListener: () => ({ remove() {} }) },
    };
    if (id === '../../components/layout') return ui;
    if (id === '../../components/maps/MapUI') return { MapPage: ui.Screen, MapHeader: ui.Head, MapDisclosure: wrap };
    if (id === '../../theme/maps') return { mapStyles: {} };
    if (id === '../../components/maps/MapViewport') return Preview;
    if (id === '../../components/maps/MapAssociations') return Associations;
    if (id === '../../services/mapService') return { mapService: service };
    if (id === '../../utils/mapDraft') return model;
    if (id === '../../utils/mapEditor') return editor;
    if (id === '../../utils/mapLinks') return linkModel;
    if (id === '../../utils/validation') return { canEditMap: () => true };
    if (id === '../../context/AuthContext' || id === '../../context/DeviceContext') return {};
    if (id === '../../theme/colors') return { colors: {} };
    if (id === '../../theme/home') return { homeTokens: {} };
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
  const props = { branchId: 'branch', branchName: 'Sucursal', accessToken: 'token',
    go: value => destinations.push(value) };
  return {
    alerts, destinations, props,
    render() {
      cursor = 0;
      const tree = mod.exports.DraftWorkspace(props);
      while (pending.length) pending.shift()();
      return tree;
    },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

function find(tree, type, predicate) {
  if (!tree || typeof tree !== 'object') return null;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  for (const child of React.Children.toArray(tree.props?.children)) {
    const result = find(child, type, predicate);
    if (result) return result;
  }
  if (tree.props?.tools) {
    const result = find(tree.props.tools, type, predicate);
    if (result) return result;
  }
  if (tree.props?.selectionTools) return find(tree.props.selectionTools, type, predicate);
  return null;
}
const button = (tree, label) => find(tree, ui.Primary, props => props.children === label);
const field = (tree, label) => find(tree, ui.FieldCard, props => props.label === label);
const preview = tree => find(tree, Preview, () => true);
const add = (screen, type = 'rectangle', point) => preview(screen.render()).onAddElement(type, point);
const associations = screen => find(screen.render(), Associations, () => true);
const html = tree => renderToStaticMarkup(tree);

test('carga, guarda una vez ante doble toque y recupera versión confirmada', async () => {
  let resolveSave;
  const writes = [];
  const screen = harness({
    readDraft: async () => initial,
    saveDraft: payload => { writes.push(payload); return new Promise(resolve => { resolveSave = resolve; }); },
  });
  screen.render(); await tick();
  field(screen.render(), 'Ancho del área').onChangeText('120');
  const save = button(screen.render(), 'Guardar').onPress;
  const pending = save();
  await save();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].baseVersion, 0);
  assert.equal(writes[0].document.width, 120);
  resolveSave({ ...initial, version: 1, document: writes[0].document });
  await pending;
  assert.match(html(screen.render()), /Cambios guardados, pero el mapa visible no cambió/);
  assert.equal(button(screen.render(), 'Guardar').disabled, true);
  screen.unmount();
});

test('409 conserva cambios y bloquea guardar hasta recargar con confirmación', async () => {
  let reads = 0;
  const screen = harness({
    readDraft: async () => { reads++; return initial; },
    saveDraft: async () => { throw { status: 409 }; },
  });
  screen.render(); await tick();
  field(screen.render(), 'Ancho del área').onChangeText('130');
  await button(screen.render(), 'Guardar').onPress();
  assert.equal(field(screen.render(), 'Ancho del área').value, '130');
  assert.equal(button(screen.render(), 'Guardar').disabled, true);
  button(screen.render(), 'Recargar mapa').onPress();
  assert.equal(reads, 1);
  const choices = screen.alerts.at(-1)[2];
  choices.find(choice => choice.text === 'Recargar').onPress();
  screen.render(); await tick();
  assert.equal(field(screen.render(), 'Ancho del área').value, '100');
  assert.equal(reads, 2);
  screen.unmount();
});

test('renovar token conserva el área editada y salir requiere confirmación', async () => {
  let reads = 0;
  const screen = harness({ readDraft: async () => { reads++; return initial; } });
  screen.render(); await tick();
  field(screen.render(), 'Largo del área').onChangeText('80');
  screen.props.accessToken = 'renewed';
  const tree = screen.render();
  await tick();
  assert.equal(reads, 1);
  assert.equal(field(screen.render(), 'Largo del área').value, '80');
  tree.props.go('panel');
  assert.deepEqual(screen.destinations, []);
  const choices = screen.alerts.at(-1)[2];
  choices.find(choice => choice.text === 'Salir sin guardar').onPress();
  assert.deepEqual(screen.destinations, ['panel']);
  screen.unmount();
});

test('una lectura tardía de una sucursal desmontada no cambia sus campos', async () => {
  let finish;
  const old = harness({ readDraft: () => new Promise(resolve => { finish = resolve; }) });
  old.render(); old.unmount();
  finish({ ...initial, version: 1, document: { width: 99, height: 80, elements: [] } });
  await tick();
  assert.equal(field(old.render(), 'Ancho del área'), null);
});

test('respuesta de guardado tras salir no muestra éxito en la pantalla desmontada', async () => {
  let finish;
  const screen = harness({
    readDraft: async () => initial,
    saveDraft: () => new Promise(resolve => { finish = resolve; }),
  });
  screen.render(); await tick();
  const pending = button(screen.render(), 'Guardar').onPress();
  screen.unmount();
  finish({ ...initial, version: 1, document: { width: 100, height: 100, elements: [] } });
  await pending;
  assert.doesNotMatch(html(screen.render()), /Mapa guardado y actualizado/);
});

test('el lienzo sigue el área local sin guardar, gestos no ensucian y entrada inválida no inventa tamaño', async () => {
  const screen = harness({ readDraft: async () => ({ ...initial, version: 1,
    document: { schema_version: 1, width: 100, height: 80, elements: [] } }) });
  screen.render(); await tick();
  assert.equal(find(screen.render(), Preview, () => true).document.width, 100);
  find(screen.render(), Preview, () => true).onGestureActive(true);
  assert.equal(screen.render().props.scrollEnabled, false);
  assert.equal(button(screen.render(), 'Guardar').disabled, true);
  find(screen.render(), Preview, () => true).onGestureActive(false);
  assert.equal(screen.render().props.scrollEnabled, true);
  field(screen.render(), 'Ancho del área').onChangeText('150');
  assert.equal(find(screen.render(), Preview, () => true).document.width, 150);
  field(screen.render(), 'Ancho del área').onChangeText('');
  assert.equal(find(screen.render(), Preview, () => true), null);
  assert.match(html(screen.render()), /Revisa el tamaño del área/);
  screen.unmount();
});

test('agregar, mover, cambiar nombre y guardar conserva identidad y se recupera al reabrir', async () => {
  let stored = initial;
  const writes = [];
  const service = {
    readDraft: async () => stored,
    saveDraft: async payload => {
      writes.push(payload);
      stored = { ...initial, version: stored.version + 1, document: structuredClone(payload.document) };
      return stored;
    },
  };
  const screen = harness(service);
  screen.render(); await tick();
  add(screen);
  const first = find(screen.render(), Preview, () => true).document.elements[0];
  assert.match(first.id, /^[\da-f-]{36}$/i);
  assert.equal(find(screen.render(), Preview, () => true).selectedElementId, first.id);
  field(screen.render(), 'Nombre de la figura').onChangeText('Estante de entrada');
  find(screen.render(), Preview, () => true).onMoveElement(first.id, 20, 30);
  assert.equal(find(screen.render(), Preview, () => true).document.elements[0].x, 20);
  assert.equal(button(screen.render(), 'Guardar').disabled, false);
  await button(screen.render(), 'Guardar').onPress();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].document.elements[0].id, first.id);
  assert.equal(writes[0].document.elements[0].label, 'Estante de entrada');
  screen.unmount();
  const reopened = harness(service);
  reopened.render(); await tick();
  assert.deepEqual(find(reopened.render(), Preview, () => true).document, stored.document);
  assert.equal(button(reopened.render(), 'Guardar').disabled, false, 'permite actualizar una copia privada recuperada');
  reopened.unmount();
});

test('eliminar desde el plano exige confirmación y no elimina estantes ni productos', async () => {
  let writes = 0;
  const screen = harness({ readDraft: async () => initial, saveDraft: async () => { writes++; } });
  screen.render(); await tick();
  add(screen);
  const id = find(screen.render(), Preview, () => true).document.elements[0].id;
  preview(screen.render()).onRemoveElement(id);
  assert.equal(find(screen.render(), Preview, () => true).document.elements.length, 1);
  assert.equal(screen.alerts.at(-1)[2][0].text, 'Cancelar');
  assert.equal(find(screen.render(), Preview, () => true).document.elements.length, 1);
  preview(screen.render()).onRemoveElement(id);
  screen.alerts.at(-1)[2].find(choice => choice.text === 'Eliminar').onPress();
  assert.equal(find(screen.render(), Preview, () => true).document.elements.length, 0);
  assert.equal(writes, 0);
  screen.unmount();
});

test('conflicto o fallo de red conserva todas las figuras locales y su aviso de salida', async () => {
  for (const status of [409, 503]) {
    const screen = harness({
      readDraft: async () => initial,
      saveDraft: async () => { throw { status }; },
    });
    screen.render(); await tick();
    add(screen);
    const before = find(screen.render(), Preview, () => true).document;
    await button(screen.render(), 'Guardar').onPress();
    assert.deepEqual(find(screen.render(), Preview, () => true).document, before);
    screen.render().props.go('panel');
    assert.deepEqual(screen.destinations, []);
    assert.equal(screen.alerts.at(-1)[0], 'Cambios sin guardar');
    screen.unmount();
  }
});

test('paleta completa conserva figuras anteriores, duplica con identidad nueva y recupera todo al reabrir', async () => {
  const legacy = editor.rectangleForMap({ width: 100, height: 100, elements: [] });
  let stored = { ...initial, version: 3, document: { schema_version: 1, width: 100, height: 100, elements: [legacy] } };
  const service = {
    readDraft: async () => stored,
    saveDraft: async ({ document, baseVersion }) => {
      assert.equal(baseVersion, stored.version);
      stored = { ...stored, version: stored.version + 1, document: structuredClone(document) };
      return stored;
    },
  };
  const screen = harness(service);
  screen.render(); await tick();
  for (const shape of editor.MAP_PALETTE) add(screen, shape.type);
  const before = preview(screen.render()).document;
  assert.deepEqual(before.elements[0], legacy);
  assert.equal(before.elements.length, 10);
  preview(screen.render()).onDuplicateElement(before.elements.at(-1).id);
  const copy = preview(screen.render()).document.elements.at(-1);
  assert.notEqual(copy.id, before.elements.at(-1).id);
  assert.equal(new Set(preview(screen.render()).document.elements.map(item => item.id)).size, 11);
  await button(screen.render(), 'Guardar').onPress();
  screen.unmount();
  const reopened = harness(service);
  reopened.render(); await tick();
  assert.deepEqual(preview(reopened.render()).document, stored.document);
  assert.deepEqual(stored.document.elements[0], legacy);
  reopened.unmount();
});

test('deshacer/rehacer incluye tamaño, área, borrar y duplicar; un gesto ocupa un solo paso', async () => {
  const screen = harness({ readDraft: async () => initial });
  screen.render(); await tick();
  add(screen, 'circle', { x: 25, y: 30 });
  const original = preview(screen.render()).document;
  const element = original.elements[0];
  const view = preview(screen.render());
  view.onGestureActive(true);
  preview(screen.render()).onMoveElement(element.id, 30, 30);
  preview(screen.render()).onMoveElement(element.id, 40, 40);
  preview(screen.render()).onGestureActive(false);
  button(screen.render(), 'Deshacer').onPress();
  assert.deepEqual(preview(screen.render()).document, original);
  button(screen.render(), 'Rehacer').onPress();
  assert.equal(preview(screen.render()).document.elements[0].x, 40);
  const moved = preview(screen.render()).document.elements[0];
  preview(screen.render()).onGestureActive(true);
  preview(screen.render()).onResizeElement(element.id, moved, 'se', 4, 4);
  preview(screen.render()).onResizeElement(element.id, moved, 'se', 8, 8);
  preview(screen.render()).onGestureActive(false);
  assert.equal(preview(screen.render()).document.elements[0].width, moved.width * 1.4);
  button(screen.render(), 'Deshacer').onPress();
  assert.deepEqual(preview(screen.render()).document.elements[0], moved);
  field(screen.render(), 'Ancho del área').onChangeText('120');
  button(screen.render(), 'Deshacer').onPress();
  assert.equal(field(screen.render(), 'Ancho del área').value, '100');
  preview(screen.render()).onDuplicateElement(element.id);
  assert.equal(button(screen.render(), 'Rehacer').disabled, true, 'editar descarta la rama futura');
  button(screen.render(), 'Deshacer').onPress();
  assert.equal(preview(screen.render()).document.elements.length, 1);
  preview(screen.render()).onRemoveElement(element.id);
  screen.alerts.at(-1)[2].find(choice => choice.text === 'Eliminar').onPress();
  assert.equal(preview(screen.render()).document.elements.length, 0);
  button(screen.render(), 'Deshacer').onPress();
  assert.deepEqual(preview(screen.render()).document.elements[0], moved);
  screen.unmount();
});

test('revisión permite seleccionar y navegar pero impide cambios incluso mediante callbacks directos', async () => {
  const screen = harness({ readDraft: async () => initial });
  screen.render(); await tick();
  add(screen);
  const editView = preview(screen.render());
  const before = editView.document;
  button(screen.render(), 'Revisar distribución').onPress();
  const view = preview(screen.render());
  assert.equal(view.mode, 'review');
  assert.equal(view.onAddElement, undefined);
  assert.equal(view.onRotateElement, undefined);
  assert.equal(field(screen.render(), 'Nombre de la figura'), null);
  assert.equal(field(screen.render(), 'Ancho del área').editable, false);
  view.onMoveElement(before.elements[0].id, 10, 10);
  view.onResizeElement(before.elements[0].id, before.elements[0], 'se', 10, 10);
  field(screen.render(), 'Ancho del área').onChangeText('300');
  assert.deepEqual(preview(screen.render()).document, before);
  button(screen.render(), 'Volver a dibujar').onPress();
  assert.equal(typeof preview(screen.render()).onAddElement, 'function');
  screen.unmount();
});

test('girar ventana, deshacer/rehacer y guardar recupera la orientación sin alterar otras figuras', async () => {
  let stored = initial;
  const service = {
    readDraft: async () => stored,
    saveDraft: async ({ document }) => {
      stored = { ...stored, version: stored.version + 1, document: structuredClone(document) };
      return stored;
    },
  };
  const screen = harness(service);
  screen.render(); await tick();
  add(screen);
  const first = preview(screen.render()).document.elements[0];
  add(screen, 'window');
  const window = preview(screen.render()).document.elements[1];
  preview(screen.render()).onRotateElement(window.id, 90);
  assert.deepEqual(preview(screen.render()).document.elements[1], { ...window, rotation: 90 });
  assert.deepEqual(preview(screen.render()).document.elements[0], first);
  button(screen.render(), 'Deshacer').onPress();
  assert.equal(preview(screen.render()).document.elements[1].rotation, 0);
  button(screen.render(), 'Rehacer').onPress();
  assert.equal(preview(screen.render()).document.elements[1].rotation, 90);
  await button(screen.render(), 'Guardar').onPress();
  screen.unmount();
  const reopened = harness(service);
  reopened.render(); await tick();
  assert.equal(preview(reopened.render()).document.elements[1].rotation, 90);
  reopened.unmount();
});

test('girar cerca del borde no pierde la figura ni oculta el mapa; permite mover y volver a girar', async () => {
  const screen = harness({ readDraft: async () => initial });
  screen.render(); await tick();
  add(screen, 'window');
  const edge = preview(screen.render()).document.elements[0];
  preview(screen.render()).onMoveElement(edge.id, edge.x, 0);
  const original = preview(screen.render()).document.elements[0];
  preview(screen.render()).onRotateElement(original.id, 90);
  assert.deepEqual(preview(screen.render()).document.elements[0], original);
  assert.match(html(screen.render()), /No hay espacio para girar/);
  preview(screen.render()).onMoveElement(original.id, original.x, 30);
  preview(screen.render()).onRotateElement(original.id, 90);
  assert.equal(preview(screen.render()).document.elements[0].rotation, 90);
  screen.unmount();
});

test('rectángulo girado llega a la orilla, se guarda y vuelve a abrir sin separación', async () => {
  const rectangle = editor.rectangleForMap({ width: 100, height: 100, elements: [] });
  let stored = { ...initial, version: 1, document: { schema_version: 1, width: 100, height: 100,
    elements: [{ ...rectangle, width: 30, height: 8 }] } };
  const service = {
    readDraft: async () => stored,
    saveDraft: async ({ document }) => {
      stored = { ...stored, version: stored.version + 1, document: structuredClone(document) };
      return stored;
    },
  };
  const screen = harness(service);
  screen.render(); await tick();
  const element = preview(screen.render()).document.elements[0];
  preview(screen.render()).onRotateElement(element.id, 90);
  preview(screen.render()).onMoveElement(element.id, -1000, element.y);
  const edge = preview(screen.render()).document.elements[0];
  assert.ok(edge.x < 0);
  assert.ok(Math.abs(editor.elementBounds(edge).left) < 1e-7);
  button(screen.render(), 'Deshacer').onPress();
  assert.ok(editor.elementBounds(preview(screen.render()).document.elements[0]).left > 0);
  button(screen.render(), 'Rehacer').onPress();
  await button(screen.render(), 'Guardar').onPress();
  screen.unmount();
  const reopened = harness(service);
  reopened.render(); await tick();
  assert.deepEqual(preview(reopened.render()).document.elements[0], edge);
  assert.ok(Math.abs(editor.elementBounds(preview(reopened.render()).document.elements[0]).left) < 1e-7);
  reopened.unmount();
});

test('Guardar asocia, conserva y actualiza el mapa público; cambios posteriores no aparecen hasta guardar', async () => {
  let stored = initial, published = null, calls = 0;
  const screen = harness({
    readDraft: async () => stored,
    saveDraft: async ({ document, links }) => {
      stored = { ...stored, version: stored.version + 1,
        document: structuredClone(document), links: structuredClone(links) };
      return stored;
    },
    publish: async payload => {
      calls++;
      assert.equal(payload.baseVersion, stored.version);
      assert.equal(payload.basePublishedVersion, published?.version || 0);
      published = structuredClone(stored);
      return published;
    },
    readPublished: async () => structuredClone(published),
  });
  screen.render(); await tick();
  add(screen);
  const figure = preview(screen.render()).document.elements[0];
  button(screen.render(), 'Asociar estantes').onPress();
  assert.equal(preview(screen.render()).onAddElement, undefined);
  associations(screen).onAssign('shelf');
  assert.equal(button(screen.render(), 'Publicar mapa'), null);
  await button(screen.render(), 'Guardar').onPress();
  assert.deepEqual(stored.links, [{ element_id: figure.id, shelf_id: 'shelf' }]);
  assert.equal(calls, 1);
  assert.match(html(screen.render()), /Mapa guardado y actualizado/);
  button(screen.render(), 'Volver a dibujar').onPress();
  field(screen.render(), 'Nombre de la figura').onChangeText('Cambio privado');
  assert.notEqual(preview(screen.render()).document.elements[0].label, published.document.elements[0].label);
  await button(screen.render(), 'Guardar').onPress();
  assert.equal(calls, 2);
  assert.deepEqual(stored.document, published.document);
  assert.deepEqual(stored.links, published.links);
  screen.unmount();
});

test('asociaciones se deshacen, no se duplican al copiar figuras y vuelven con deshacer eliminación', async () => {
  let stored;
  const screen = harness({
    readDraft: async () => initial,
    saveDraft: async ({ document, links }) => {
      stored = { ...initial, version: 1, document, links };
      return stored;
    },
  });
  screen.render(); await tick();
  add(screen);
  const first = preview(screen.render()).document.elements[0];
  button(screen.render(), 'Asociar estantes').onPress();
  associations(screen).onAssign('shelf');
  assert.equal(associations(screen).links.length, 1);
  button(screen.render(), 'Deshacer').onPress();
  assert.equal(associations(screen).links.length, 0);
  button(screen.render(), 'Rehacer').onPress();
  assert.equal(associations(screen).links.length, 1);
  button(screen.render(), 'Volver a dibujar').onPress();
  preview(screen.render()).onDuplicateElement(first.id);
  button(screen.render(), 'Asociar estantes').onPress();
  assert.equal(associations(screen).links.length, 1, 'duplicar figura no duplica estante');
  associations(screen).onAssign('shelf');
  assert.match(html(screen.render()), /ya está colocado/);
  assert.equal(associations(screen).links.length, 1);
  preview(screen.render()).onSelectElement(first.id);
  button(screen.render(), 'Volver a dibujar').onPress();
  preview(screen.render()).onRemoveElement(first.id);
  screen.alerts.at(-1)[2].find(choice => choice.text === 'Eliminar').onPress();
  await button(screen.render(), 'Guardar').onPress();
  assert.equal(stored.links.length, 0);
  button(screen.render(), 'Deshacer').onPress();
  button(screen.render(), 'Asociar estantes').onPress();
  assert.deepEqual(associations(screen).links, [{ element_id: first.id, shelf_id: 'shelf' }]);
  screen.unmount();
});

test('conflicto de publicación conserva dibujo y vínculos hasta recarga confirmada', async () => {
  const element = editor.rectangleForMap({ width: 100, height: 100, elements: [] });
  const stored = { ...initial, version: 4, published_version: 2,
    document: { schema_version: 1, width: 100, height: 100, elements: [element] },
    links: [{ element_id: element.id, shelf_id: 'shelf' }] };
  const screen = harness({
    readDraft: async () => structuredClone(stored),
    saveDraft: async () => structuredClone(stored),
    publish: async () => { throw { status: 409 }; },
  });
  screen.render(); await tick();
  preview(screen.render()).onSelectElement(element.id);
  button(screen.render(), 'Asociar estantes').onPress();
  await button(screen.render(), 'Guardar').onPress();
  assert.deepEqual(preview(screen.render()).document, stored.document);
  assert.deepEqual(associations(screen).links, stored.links);
  assert.equal(button(screen.render(), 'Guardar').disabled, true);
  assert.match(html(screen.render()), /Tus cambios están guardados/);
  assert.ok(button(screen.render(), 'Recargar mapa'));
  screen.unmount();
});

test('tocar figura abre selector directo junto al mapa; cancelar y volver a dibujar no cambian vínculos', async () => {
  const screen = harness({ readDraft: async () => initial });
  screen.render(); await tick();
  add(screen);
  const id = preview(screen.render()).document.elements[0].id;
  button(screen.render(), 'Asociar estantes').onPress();
  assert.equal(preview(screen.render()).compact, true);
  assert.equal(associations(screen).pickerTarget, null, 'entrar al paso no abre ventanas automáticamente');
  assert.equal(field(screen.render(), 'Ancho del área'), null, 'no mezclar tamaño del área con colocación');
  preview(screen.render()).onSelectElement(id);
  assert.equal(associations(screen).pickerTarget, id);
  associations(screen).onClosePicker();
  assert.equal(associations(screen).pickerTarget, null);
  assert.deepEqual(associations(screen).links, []);
  associations(screen).onOpenPicker(id);
  assert.equal(associations(screen).pickerTarget, id);
  assert.equal(associations(screen).onAssign('shelf'), true);
  associations(screen).onClosePicker();
  assert.deepEqual(associations(screen).links, [{ element_id: id, shelf_id: 'shelf' }]);
  button(screen.render(), 'Volver a dibujar').onPress();
  assert.equal(preview(screen.render()).compact, false);
  assert.notEqual(field(screen.render(), 'Ancho del área'), null);
  button(screen.render(), 'Asociar estantes').onPress();
  assert.deepEqual(associations(screen).links, [{ element_id: id, shelf_id: 'shelf' }]);
  assert.equal(associations(screen).pickerTarget, null);
  screen.unmount();
});

test('R15 editor coloca el plano antes de herramientas, propiedades, configuración y publicación', async () => {
  const screen = harness({ readDraft: async () => initial });
  screen.render(); await tick();
  let markup = html(screen.render());
  assert.ok(markup.indexOf('Vista previa del mapa') < markup.indexOf('Herramientas'));
  assert.equal(preview(screen.render()).mapFirst, true);
  assert.doesNotMatch(markup, /Estás editando el borrador privado/);
  add(screen);
  markup = html(screen.render());
  for (const text of ['Nombre de la figura', 'Ancho del área', 'Guardar']) {
    assert.ok(markup.indexOf('Vista previa del mapa') < markup.indexOf(text), text);
  }
  button(screen.render(), 'Asociar estantes').onPress();
  markup = html(screen.render());
  assert.ok(markup.indexOf('Vista previa del mapa') < markup.indexOf('Guardar'));
  assert.doesNotMatch(markup, /Publicar mapa|Guardar borrador|Información del mapa|Tamaño y posición/);
  assert.equal(preview(screen.render()).mapFirst, true);
  screen.unmount();
});

function savedMapService(options = {}) {
  const figure = editor.rectangleForMap({ width: 100, height: 100, elements: [] });
  let draft = { ...initial, version: 4, published_version: 2,
    document: { schema_version: 1, width: 100, height: 100, elements: [figure] },
    links: [{ element_id: figure.id, shelf_id: 'shelf' }] };
  let published = { version: 2, document: structuredClone(draft.document), links: structuredClone(draft.links) };
  const calls = [];
  const service = {
    readDraft: async () => structuredClone(draft),
    saveDraft: async payload => {
      calls.push(['save', payload]);
      draft = { ...draft, version: draft.version + 1, document: structuredClone(payload.document), links: payload.links };
      return structuredClone(draft);
    },
    publish: async payload => {
      calls.push(['publish', payload]);
      if (options.publish) await options.publish();
      assert.equal(payload.baseVersion, draft.version);
      assert.equal(payload.basePublishedVersion, draft.published_version);
      published = { version: draft.published_version + 1, document: structuredClone(draft.document),
        links: draft.links.map(link => ({ ...link, shelf_name: 'Nombre real del estante' })) };
      draft.published_version = published.version;
      return structuredClone(published);
    },
    readPublished: async () => {
      calls.push(['read']);
      return options.read ? options.read(published) : structuredClone(published);
    },
  };
  return { service, calls, figure, get published() { return published; } };
}

test('Guardar cambia nombre, usa versiones confirmadas y relee la copia pública sin confundir nombre del estante', async () => {
  const fixture = savedMapService();
  const screen = harness(fixture.service);
  screen.render(); await tick();
  preview(screen.render()).onSelectElement(fixture.figure.id);
  field(screen.render(), 'Nombre de la figura').onChangeText('Repisa nueva');
  await button(screen.render(), 'Guardar').onPress();
  assert.deepEqual(fixture.calls.map(call => call[0]), ['save', 'publish', 'read']);
  assert.equal(fixture.calls[1][1].baseVersion, 5);
  assert.equal(fixture.calls[1][1].basePublishedVersion, 2);
  assert.equal(fixture.published.document.elements[0].label, 'Repisa nueva');
  assert.match(html(screen.render()), /Mapa guardado y actualizado/);
  assert.equal(button(screen.render(), 'Guardar').disabled, true);
  screen.unmount();
});

test('si publicar falla, conserva la copia guardada y Guardar reintenta sin fingir éxito', async () => {
  let fail = true;
  const fixture = savedMapService({ publish: () => { if (fail) throw { status: 503 }; } });
  const screen = harness(fixture.service);
  screen.render(); await tick();
  preview(screen.render()).onSelectElement(fixture.figure.id);
  field(screen.render(), 'Nombre de la figura').onChangeText('Nuevo nombre');
  await button(screen.render(), 'Guardar').onPress();
  assert.equal(field(screen.render(), 'Nombre de la figura').value, 'Nuevo nombre');
  assert.match(html(screen.render()), /Tus cambios están guardados/);
  assert.doesNotMatch(html(screen.render()), /Mapa guardado y actualizado/);
  assert.equal(button(screen.render(), 'Guardar').disabled, false);
  fail = false;
  await button(screen.render(), 'Guardar').onPress();
  assert.match(html(screen.render()), /Mapa guardado y actualizado/);
  screen.unmount();
});

test('si la consulta devuelve copia vieja o falla no anuncia éxito; reintenta con la versión pública nueva', async () => {
  for (const failure of ['old', 'network']) {
    let fail = true;
    const fixture = savedMapService({ read: published => {
      if (!fail) return structuredClone(published);
      if (failure === 'network') throw new Error('Sin red');
      return { ...published, version: 1 };
    } });
    const screen = harness(fixture.service);
    screen.render(); await tick();
    await button(screen.render(), 'Guardar').onPress();
    assert.doesNotMatch(html(screen.render()), /Mapa guardado y actualizado/);
    assert.equal(button(screen.render(), 'Guardar').disabled, false);
    fail = false;
    await button(screen.render(), 'Guardar').onPress();
    assert.equal(fixture.calls.filter(call => call[0] === 'publish')[1][1].basePublishedVersion, 3);
    assert.match(html(screen.render()), /Mapa guardado y actualizado/);
    screen.unmount();
  }
});

test('Guardar bloquea doble toque y edición durante publicación, y no relee tras desmontar', async () => {
  let finish;
  const fixture = savedMapService({ publish: () => new Promise(resolve => { finish = resolve; }) });
  const screen = harness(fixture.service);
  screen.render(); await tick();
  preview(screen.render()).onSelectElement(fixture.figure.id);
  const change = field(screen.render(), 'Nombre de la figura').onChangeText;
  const save = button(screen.render(), 'Guardar').onPress;
  const pending = save();
  await tick();
  await save();
  change('Cambio durante guardado');
  assert.equal(fixture.calls.filter(call => call[0] === 'save').length, 1);
  assert.notEqual(field(screen.render(), 'Nombre de la figura').value, 'Cambio durante guardado');
  screen.unmount();
  finish();
  await pending;
  assert.equal(fixture.calls.some(call => call[0] === 'read'), false);
});

test('duplicado tiene identidad independiente, conserva original y no copia asociación al estante', async () => {
  const fixture = savedMapService();
  const screen = harness(fixture.service);
  screen.render(); await tick();
  preview(screen.render()).onSelectElement(fixture.figure.id);
  preview(screen.render()).onDuplicateElement(fixture.figure.id);
  const copy = preview(screen.render()).document.elements[1];
  assert.notEqual(copy.id, fixture.figure.id);
  field(screen.render(), 'Nombre de la figura').onChangeText('Copia independiente');
  assert.deepEqual(preview(screen.render()).document.elements[0], fixture.figure);
  button(screen.render(), 'Asociar estantes').onPress();
  assert.deepEqual(associations(screen).links, [{ element_id: fixture.figure.id, shelf_id: 'shelf' }]);
  screen.unmount();
});
