// Pruebas de render y gestos simulados; no sustituyen pruebas táctiles nativas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as model from '../src/utils/mapViewport.js';
import * as editor from '../src/utils/mapEditor.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const wrap = ({ children }) => React.createElement('div', null, children);
const Scene = () => React.createElement('div', null, 'Dibujo del plano');
const Palette = () => null;

function load(path, replacements) {
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => id in replacements ? replacements[id] : require(id);
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  });
  mod._compile(code, filename);
  return mod.exports;
}

function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return null;
  if (predicate(tree)) return tree.props;
  for (const child of React.Children.toArray(tree.props?.children)) {
    const found = find(child, predicate);
    if (found) return found;
  }
  return null;
}

function harness(document = { width: 100, height: 100, elements: [] }, options = {}) {
  const slots = [], effects = [], pending = [], active = [];
  let index = 0, responders;
  const hooks = {
    ...React,
    useState(initial) {
      const key = index++;
      if (!(key in slots)) slots[key] = typeof initial === 'function' ? initial() : initial;
      return [slots[key], next => { slots[key] = typeof next === 'function' ? next(slots[key]) : next; }];
    },
    useRef(initial) {
      const key = index++;
      if (!(key in slots)) slots[key] = { current: initial };
      return slots[key];
    },
    useMemo(callback, deps) {
      const key = index++, previous = slots[key];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i])))
        slots[key] = { value: callback(), deps };
      return slots[key].value;
    },
    useEffect(callback, deps) {
      const key = index++, previous = effects[key];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) pending.push(() => {
        previous?.cleanup?.(); effects[key] = { deps, cleanup: callback() };
      });
    },
  };
  const component = load('../src/components/maps/MapViewport.js', {
    react: hooks,
    'react-native': {
      View: wrap, Text: wrap, Pressable: wrap,
      StyleSheet: { create: styles => styles, absoluteFill: {} },
      PanResponder: { create: callbacks => { responders = callbacks; return { panHandlers: {} }; } },
    },
    './MapScene': { __esModule: true, default: Scene },
    './MapPalette': { __esModule: true, default: Palette },
    '../../theme/colors': { colors: {} },
    '../../utils/mapViewport': model,
    '../../utils/mapEditor': editor,
  });
  const props = { document, onGestureActive: value => active.push(value), ...options };
  const render = () => {
    index = 0;
    const tree = component.MapViewportContent(props);
    while (pending.length) pending.shift()();
    return tree;
  };
  const layout = () => {
    find(render(), node => typeof node.props?.onLayout === 'function')
      .onLayout({ nativeEvent: { layout: { width: 320, height: 320 } } });
    return render();
  };
  return { render, layout, active, props,
    controls: () => responders,
    camera: () => find(render(), node => node.type === Scene).camera,
    palette: () => find(render(), node => node.type === Palette),
    measure: callback => {
      const props = find(render(), node => node.props?.collapsable === false);
      props.ref.current = { measure: callback };
    },
    unmount: () => effects.forEach(effect => effect?.cleanup?.()),
  };
}

const control = (tree, label) => find(tree, node => node.props?.label === label);
const event = points => ({ nativeEvent: { touches: points.map(([locationX, locationY]) => ({ locationX, locationY })) } });

test('visor vacío muestra el área, controles accesibles y no inventa muebles', () => {
  const screen = harness();
  assert.match(renderToStaticMarkup(screen.render()), /Preparando el área/);
  const tree = screen.layout();
  const html = renderToStaticMarkup(tree);
  assert.match(html, /Vista previa del mapa/);
  assert.match(html, /Aún no hay figuras/);
  assert.equal(control(tree, 'Alejar mapa').disabled, true);
  control(tree, 'Acercar mapa').onPress();
  assert.equal(screen.camera().zoom, 1.5);
  control(screen.render(), 'Ajustar mapa a pantalla').onPress();
  assert.deepEqual(screen.camera(), { zoom: 1, x: 0, y: 0 });
  screen.unmount();
});

test('pellizco/arrastre no cambia geometría y siempre libera el scroll al terminar', () => {
  const doc = { width: 100, height: 100, elements: [] };
  const snapshot = JSON.stringify(doc);
  const screen = harness(doc);
  screen.layout();
  const gesture = screen.controls();
  gesture.onPanResponderGrant(event([[120, 160], [200, 160]]));
  assert.equal(screen.active.at(-1), true);
  gesture.onPanResponderMove(event([[80, 160], [240, 160]]));
  assert.equal(screen.camera().zoom, 2);
  gesture.onPanResponderRelease();
  assert.equal(screen.active.at(-1), false);
  screen.controls().onPanResponderGrant(event([[100, 100]]));
  screen.controls().onPanResponderMove(event([[130, 120]]));
  assert.equal(screen.camera().x, 30);
  assert.equal(screen.camera().y, 20);
  screen.controls().onPanResponderTerminate();
  assert.equal(screen.active.at(-1), false);
  assert.equal(JSON.stringify(doc), snapshot);
  screen.unmount();
  assert.equal(screen.active.at(-1), false);
});

test('cambiar de dos dedos a uno no arrastra accidentalmente la cámara; layout nuevo restablece ajuste', () => {
  const screen = harness();
  screen.layout();
  screen.controls().onPanResponderGrant(event([[120, 160], [200, 160]]));
  screen.controls().onPanResponderMove(event([[80, 160], [240, 160]]));
  const before = screen.camera();
  screen.controls().onPanResponderMove(event([[240, 160]]));
  assert.deepEqual(screen.camera(), before);
  screen.controls().onPanResponderMove(event([[230, 150]]));
  assert.deepEqual(screen.camera(), before);
  find(screen.render(), node => typeof node.props?.onLayout === 'function')
    .onLayout({ nativeEvent: { layout: { width: 500, height: 320 } } });
  assert.deepEqual(screen.camera(), { zoom: 1, x: 0, y: 0 });
  assert.equal(screen.active.at(-1), false);
  screen.unmount();
});

test('toque y lista seleccionan la figura persistida sin activar edición', () => {
  const screen = harness({ width: 100, height: 100, elements: [
    { id: 'shelf', label: 'Entrada', kind: 'rectangle', x: 40, y: 40, width: 20, height: 20, rotation: 0 },
  ] });
  screen.layout();
  screen.controls().onPanResponderGrant(event([[160, 160]]));
  screen.controls().onPanResponderRelease();
  assert.equal(find(screen.render(), node => node.type === Scene).selectedId, 'shelf');
  assert.match(renderToStaticMarkup(screen.render()), /Seleccionado: Entrada/);
  screen.controls().onPanResponderGrant(event([[310, 310]]));
  screen.controls().onPanResponderRelease();
  assert.equal(find(screen.render(), node => node.type === Scene).selectedId, null);
  find(screen.render(), node => node.props?.accessibilityState?.selected === false
    && typeof node.props?.onPress === 'function' && node.props?.children?.props?.children === 'Entrada').onPress();
  assert.equal(find(screen.render(), node => node.type === Scene).selectedId, 'shelf');
  screen.unmount();
});

test('SVG dibuja geometría y símbolos sin atributos nativos inválidos en el DOM', (t) => {
  const errors = [];
  t.mock.method(console, 'error', (...args) => errors.push(args));
  const colors = { navy: '#123' };
  const symbols = load('../src/components/maps/MapScene.js', {
    'react-native-svg': { __esModule: true, default: 'svg',
      G: 'g', Rect: 'rect', Ellipse: 'ellipse', Polygon: 'polygon', Line: 'line', Path: 'path', Text: 'text' },
    '../../theme/colors': { colors },
    '../../utils/mapViewport': model,
  });
  const doc = { width: 100, height: 80, elements: [] };
  const props = { document: doc, viewport: { width: 320, height: 320 }, camera: { zoom: 1, x: 0, y: 0 } };
  assert.equal(Object.hasOwn(symbols.default(props).props, 'accessible'), false,
    'el SVG web no debe recibir accessible={false} de React Native');
  const empty = renderToStaticMarkup(React.createElement(symbols.default, props));
  assert.equal((empty.match(/<rect/g) || []).length, 1, 'solo área, sin figuras de ejemplo');
  for (const kind of Object.keys(model.mapKindLabels)) {
    const element = { id: kind, kind, label: 'Objeto', x: 20, y: 20, width: 30, height: 30, rotation: 45 };
    const html = renderToStaticMarkup(React.createElement(symbols.default, {
      ...props, document: { ...doc, elements: [element] }, selectedId: kind,
    }));
    assert.match(html, /rotate\(45 35 35\) translate\(20 20\)/);
    assert.match(html, /Objeto/);
    assert.match(html, /#006b65/);
    if (kind === 'ellipse') assert.match(html, /<ellipse/);
    if (kind === 'hexagon') assert.match(html, /<polygon/);
    if (kind.includes('door')) assert.match(html, /<path/);
  }
  assert.deepEqual(errors, [], 'el render DOM no debe emitir advertencias de atributos');
});

test('editor arrastra figura en unidades del mapa con zoom sin reiniciar el gesto al renderizar', () => {
  const element = { id: 'rect', kind: 'rectangle', label: 'Rectángulo', x: 40, y: 40,
    width: 20, height: 20, rotation: 0 };
  const moves = [];
  const screen = harness({ width: 100, height: 100, elements: [element] }, {
    mode: 'move', selectedElementId: 'rect',
    onSelectElement: () => {},
    onMoveElement: (id, x, y) => {
      moves.push({ id, x, y });
      screen.props.document = { ...screen.props.document, elements: [{ ...element, x, y }] };
    },
  });
  screen.layout();
  control(screen.render(), 'Acercar mapa').onPress();
  const responder = screen.controls();
  responder.onPanResponderGrant(event([[160, 160]]));
  responder.onPanResponderMove(event([[181.6, 160]]));
  screen.render(); // El documento cambia cada frame del arrastre.
  assert.equal(screen.controls(), responder, 'mantener el mismo PanResponder durante el gesto');
  responder.onPanResponderMove(event([[203.2, 160]]));
  assert.ok(Math.abs(moves[0].x - 45) < 1e-8);
  assert.ok(Math.abs(moves[1].x - 50) < 1e-8, 'delta siempre desde la posición inicial, no acumulado por frame');
  assert.equal(moves[1].id, 'rect');
  assert.equal(screen.camera().x, 0, 'no desplaza la cámara al mover una figura');
  responder.onPanResponderRelease();
  assert.equal(screen.active.at(-1), false);
  screen.unmount();
});

test('pellizcar una figura no la mueve; modo recorrer y guardado deshabilitan edición', () => {
  const doc = { width: 100, height: 100, elements: [
    { id: 'rect', kind: 'rectangle', x: 40, y: 40, width: 20, height: 20, rotation: 0 },
  ] };
  const moves = [];
  const screen = harness(doc, { mode: 'move', onMoveElement: (...args) => moves.push(args) });
  screen.layout();
  screen.controls().onPanResponderGrant(event([[160, 160]]));
  screen.controls().onPanResponderMove(event([[120, 160], [200, 160]]));
  screen.controls().onPanResponderMove(event([[80, 160], [240, 160]]));
  assert.equal(moves.length, 0);
  assert.equal(screen.camera().zoom, 2);
  screen.controls().onPanResponderRelease();
  for (const options of [{ mode: 'pan', disabled: false }, { mode: 'move', disabled: true }]) {
    Object.assign(screen.props, options); screen.render();
    screen.controls().onPanResponderGrant(event([[160, 160]]));
    screen.controls().onPanResponderMove(event([[180, 180]]));
    screen.controls().onPanResponderRelease();
    assert.equal(moves.length, 0);
  }
  screen.unmount();
});

test('arrastrar un control de esquina redimensiona desde el inicio con zoom sin mover la figura ni la cámara', () => {
  const element = { id: 'rect', kind: 'rectangle', x: 40, y: 40, width: 20, height: 20, rotation: 45 };
  const calls = [];
  const screen = harness({ width: 100, height: 100, elements: [element] }, {
    mode: 'move', selectedElementId: 'rect', onMoveElement: () => assert.fail('no mover'),
    onResizeElement: (...args) => calls.push(args),
  });
  screen.layout();
  control(screen.render(), 'Acercar mapa').onPress();
  const gesture = screen.controls();
  const handle = model.mapResizeHandles(screen.props.document, { width: 320, height: 320 }, screen.camera(), 'rect').find(item => item.id === 'se');
  gesture.onPanResponderGrant(event([[handle.x, handle.y]]));
  gesture.onPanResponderMove(event([[handle.x + 21.6, handle.y + 21.6]]));
  screen.render();
  gesture.onPanResponderMove(event([[handle.x + 43.2, handle.y + 43.2]]));
  assert.equal(calls.length, 2);
  assert.equal(calls[1][1], element);
  assert.equal(calls[0][2], 'se');
  assert.ok(Math.abs(calls[0][3] - 5) < 1e-7);
  assert.ok(Math.abs(calls[1][3] - 10) < 1e-7, 'delta desde el inicio, no acumulado');
  assert.equal(screen.camera().zoom, 1.5);
  assert.deepEqual(screen.camera(), { zoom: 1.5, x: 0, y: 0 });
  gesture.onPanResponderRelease();
  assert.equal(screen.active.at(-1), false);
  screen.unmount();
});

test('añadir segundo dedo después de tocar figura pasa a zoom sin redimensionar', () => {
  const element = { id: 'rect', kind: 'rectangle', x: 40, y: 40, width: 20, height: 20, rotation: 0 };
  const calls = [];
  const screen = harness({ width: 100, height: 100, elements: [element] }, {
    mode: 'move', onMoveElement: () => assert.fail('no mover'),
    onResizeElement: (...args) => calls.push(args),
  });
  screen.layout();
  const gesture = screen.controls();
  gesture.onPanResponderGrant(event([[140, 140]]));
  gesture.onPanResponderStart(event([[140, 140], [180, 180]]));
  gesture.onPanResponderMove(event([[130, 130], [190, 190]]));
  assert.equal(calls.length, 0);
  assert.equal(screen.camera().zoom, 1.5);
  gesture.onPanResponderRelease();
  screen.unmount();
});

test('dos dedos siempre acercan el mapa, incluso encima de la figura seleccionada', () => {
  const element = { id: 'rect', kind: 'rectangle', x: 40, y: 40, width: 20, height: 20, rotation: 0 };
  for (const mode of ['move', 'pan', 'review']) {
    const screen = harness({ width: 100, height: 100, elements: [element] }, {
      mode, selectedElementId: 'rect', onMoveElement: () => assert.fail('no mover'),
      onResizeElement: () => assert.fail('no redimensionar'),
    });
    screen.layout();
    const points = [[140, 140], [180, 180]];
    screen.controls().onPanResponderGrant(event(points));
    screen.controls().onPanResponderMove(event([[130, 130], [190, 190]]));
    assert.ok(screen.camera().zoom > 1);
    screen.controls().onPanResponderRelease();
    screen.unmount();
  }
});

test('un toque en esquina conserva selección; recorrer, revisión y guardado no ofrecen controles de tamaño', () => {
  const element = { id: 'rect', kind: 'rectangle', x: 40, y: 40, width: 20, height: 20, rotation: 0 };
  const selected = [];
  const screen = harness({ width: 100, height: 100, elements: [element] }, {
    mode: 'move', selectedElementId: 'rect', onMoveElement() {},
    onSelectElement: id => selected.push(id), onResizeElement: () => assert.fail('sin arrastre'),
  });
  screen.layout();
  assert.equal(find(screen.render(), node => node.type === Scene).resizeHandles, true);
  const handle = model.mapResizeHandles(screen.props.document, { width: 320, height: 320 }, screen.camera(), 'rect')[0];
  screen.controls().onPanResponderGrant(event([[handle.x, handle.y]]));
  screen.controls().onPanResponderRelease();
  assert.deepEqual(selected, []);
  for (const options of [{ mode: 'pan' }, { mode: 'review' }, { mode: 'move', disabled: true }]) {
    Object.assign(screen.props, options); screen.render();
    assert.equal(find(screen.render(), node => node.type === Scene).resizeHandles, false);
    screen.controls().onPanResponderGrant(event([[handle.x, handle.y]]));
    screen.controls().onPanResponderMove(event([[handle.x - 30, handle.y - 30]]));
    screen.controls().onPanResponderRelease();
  }
  screen.unmount();
});

test('SVG dibuja los cuatro controles por encima de las figuras solo en edición', () => {
  const symbols = load('../src/components/maps/MapScene.js', {
    'react-native-svg': { __esModule: true, default: 'svg',
      G: 'g', Rect: 'rect', Ellipse: 'ellipse', Polygon: 'polygon', Line: 'line', Path: 'path', Text: 'text' },
    '../../theme/colors': { colors: {} }, '../../utils/mapViewport': model,
  });
  const element = { id: 'rect', kind: 'rectangle', x: 40, y: 40, width: 20, height: 20, rotation: 0 };
  const props = { document: { width: 100, height: 100, elements: [element] },
    viewport: { width: 320, height: 320 }, camera: { zoom: 1, x: 0, y: 0 }, selectedId: 'rect' };
  const readonly = renderToStaticMarkup(React.createElement(symbols.default, props));
  const edit = renderToStaticMarkup(React.createElement(symbols.default, { ...props, resizeHandles: true }));
  assert.equal((readonly.match(/<ellipse/g) || []).length, 0);
  assert.equal((edit.match(/rx="11"/g) || []).length, 4);
  assert.ok(edit.lastIndexOf('<ellipse') > edit.lastIndexOf('<rect'));
});

test('soltar desde paleta convierte coordenadas con zoom y rechaza fuera, revisión y respuestas tardías', () => {
  const calls = [];
  const screen = harness(undefined, { mode: 'move', onMoveElement() {},
    onAddElement: (...args) => calls.push(args) });
  screen.layout();
  screen.measure(callback => callback(0, 0, 320, 320, 10, 50));
  control(screen.render(), 'Acercar mapa').onPress();
  screen.palette().onDrop('circle', { x: 170, y: 210 });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], ['circle', { x: 50, y: 50 }]);
  screen.palette().onDrop('wall', { x: 999, y: 999 });
  assert.equal(calls.length, 1);
  let complete;
  screen.measure(callback => { complete = callback; });
  screen.palette().onDrop('hexagon', { x: 170, y: 210 });
  screen.props.onAddElement = undefined; screen.render();
  complete(0, 0, 320, 320, 10, 50);
  assert.equal(calls.length, 1);
  screen.props.onAddElement = (...args) => calls.push(args); screen.render();
  screen.palette().onDrop('window', { x: 170, y: 210 });
  screen.unmount();
  complete(0, 0, 320, 320, 10, 50);
  assert.equal(calls.length, 1);
});

test('actualizar callbacks al arrastrar no libera el scroll hasta terminar el gesto', () => {
  const screen = harness();
  screen.layout();
  screen.controls().onPanResponderGrant(event([[160, 160]]));
  const active = [];
  screen.props.onGestureActive = value => active.push(value);
  screen.render();
  assert.deepEqual(active, []);
  screen.controls().onPanResponderRelease();
  assert.deepEqual(active, [false]);
  screen.unmount();
});

test('modo compacto coloca ficha inmediatamente junto al lienzo y conserva lista alternativa desplegable', () => {
  const element = { id: 'rect', kind: 'rectangle', label: 'Figura para elegir', x: 40, y: 40,
    width: 20, height: 20, rotation: 0 };
  const screen = harness({ width: 100, height: 100, elements: [element] }, {
    compact: true, children: React.createElement('span', null, 'FICHA DE ESTANTE'),
  });
  screen.layout();
  const html = renderToStaticMarkup(screen.render());
  assert.ok(html.indexOf('Dibujo del plano') < html.indexOf('FICHA DE ESTANTE'));
  assert.ok(html.indexOf('FICHA DE ESTANTE') < html.indexOf('Ajustar a pantalla'));
  assert.doesNotMatch(html, /Figura para elegir|Acercamiento:|cuadrícula/);
  control(screen.render(), 'Elegir figura desde una lista').onPress();
  assert.match(renderToStaticMarkup(screen.render()), /Figura para elegir/);
  control(screen.render(), 'Ocultar lista de figuras').onPress();
  assert.doesNotMatch(renderToStaticMarkup(screen.render()), /Figura para elegir/);
  screen.unmount();
});

test('botones de orientación visibles junto al mapa giran la seleccionada y desaparecen en revisión', () => {
  const calls = [];
  const screen = harness({ width: 100, height: 100, elements: [
    { id: 'window', kind: 'window', label: 'Ventana', x: 40, y: 40, width: 20, height: 2, rotation: 0 },
  ] }, { mode: 'move', selectedElementId: 'window',
    onRotateElement: (...args) => calls.push(args) });
  screen.layout();
  control(screen.render(), 'Girar figura 90 grados a la derecha').onPress();
  control(screen.render(), 'Girar figura 90 grados a la izquierda').onPress();
  assert.deepEqual(calls, [['window', 90], ['window', -90]]);
  screen.props.document.elements[0].rotation = 90;
  assert.match(renderToStaticMarkup(screen.render()), /Giro actual: 90°/);
  screen.props.disabled = true;
  assert.equal(control(screen.render(), 'Girar figura 90 grados a la derecha').disabled, true);
  screen.props.mode = 'review';
  assert.equal(control(screen.render(), 'Girar figura 90 grados a la derecha'), null);
  screen.unmount();
});

function paletteHarness() {
  const slots = [], effects = [], pending = [], active = [], added = [], dropped = [];
  let index = 0, responder;
  const hooks = {
    ...React,
    useState(initial) {
      const key = index++;
      if (!(key in slots)) slots[key] = typeof initial === 'function' ? initial() : initial;
      return [slots[key], next => { slots[key] = typeof next === 'function' ? next(slots[key]) : next; }];
    },
    useRef(initial) {
      const key = index++;
      if (!(key in slots)) slots[key] = { current: initial };
      return slots[key];
    },
    useEffect(callback, deps) {
      const key = index++, previous = effects[key];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i])))
        pending.push(() => { previous?.cleanup?.(); effects[key] = { deps, cleanup: callback() }; });
    },
  };
  const Palette = load('../src/components/maps/MapPalette.js', {
    react: hooks,
    'react-native': { View: wrap, Text: wrap, Pressable: wrap, StyleSheet: { create: value => value },
      PanResponder: { create: callbacks => { responder = callbacks; return { panHandlers: {} }; } } },
    '../../theme/colors': { colors: {} },
    '../../utils/mapEditor': editor,
  }).default;
  const props = { disabled: false, onAdd: type => added.push(type),
    onDrop: (...args) => dropped.push(args), onGestureActive: value => active.push(value) };
  return {
    active, added, dropped, props,
    render() {
      index = 0; const tree = Palette(props);
      while (pending.length) pending.shift()();
      return tree;
    },
    controls: () => responder,
    unmount: () => effects.forEach(effect => effect?.cleanup?.()),
  };
}

const pageEvent = (pageX, pageY, count = 1) => ({ nativeEvent: { pageX, pageY, touches: Array(count).fill({}) } });

test('paleta agrega cada forma al centro y arrastra la elegida; cancelar o añadir segundo dedo no coloca', () => {
  const palette = paletteHarness();
  for (const shape of editor.MAP_PALETTE) {
    find(palette.render(), node => node.props?.accessibilityLabel === `Elegir ${shape.label.toLowerCase()}`).onPress();
    find(palette.render(), node => node.props?.accessibilityLabel === `Agregar ${shape.label.toLowerCase()} al centro`).onPress();
    assert.equal(palette.added.at(-1), shape.type);
  }
  const responder = palette.controls();
  responder.onPanResponderGrant(pageEvent(30, 100));
  palette.render();
  responder.onPanResponderRelease(pageEvent(170, 210, 0));
  assert.deepEqual(palette.dropped, [['window', { x: 170, y: 210 }]]);
  assert.equal(palette.active.at(-1), false);
  responder.onPanResponderGrant(pageEvent(30, 100));
  responder.onPanResponderStart(pageEvent(30, 100, 2));
  responder.onPanResponderRelease(pageEvent(170, 210, 0));
  responder.onPanResponderGrant(pageEvent(30, 100));
  responder.onPanResponderTerminate();
  assert.equal(palette.dropped.length, 1);
  assert.equal(palette.active.at(-1), false);
  palette.props.disabled = true; palette.render();
  assert.equal(responder.onStartShouldSetPanResponder(), false);
  palette.unmount();
});
