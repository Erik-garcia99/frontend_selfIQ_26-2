import test from 'node:test';
import assert from 'node:assert/strict';
import { boundCamera, mapTransform, mapPoint, zoomMap, pickMapElement, touchFrame, mapElementLabel,
  mapResizeHandles, mapFigureHandles, pickMapResizeHandle } from '../src/utils/mapViewport.js';

const document = { width: 200, height: 100, elements: [] };
const viewport = { width: 320, height: 320 };
const fit = { zoom: 1, x: 0, y: 0 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);

test('área proporcional y centrada en teléfono, horizontal y tamaños extremos', () => {
  const transform = mapTransform(document, viewport);
  near(transform.scale, 1.44);
  near(transform.left, 16);
  near(transform.top, 88);
  near(200 * transform.scale / (100 * transform.scale), 2);
  for (const width of [1, 100, 10000]) for (const height of [1, 100, 10000]) {
    const result = mapTransform({ width, height }, { width: 280, height: 320 });
    assert.ok(Number.isFinite(result.scale) && result.scale > 0);
    assert.ok(result.left >= 15.99 && result.top >= 15.99);
  }
  const landscape = mapTransform(document, { width: 700, height: 320 });
  near(landscape.scale, 2.88);
});

test('zoom mantiene el punto bajo los dedos si no alcanza límites', () => {
  const square = { width: 100, height: 100, elements: [] };
  const camera = { zoom: 3, x: 0, y: 0 };
  const anchor = { x: 140, y: 130 };
  const before = mapPoint(square, viewport, camera, anchor);
  const zoomed = zoomMap(square, viewport, camera, 1.5, anchor);
  const after = mapPoint(square, viewport, zoomed, anchor);
  near(before.x, after.x);
  near(before.y, after.y);
  assert.equal(zoomed.zoom, 4.5);
});

test('desplazamiento acotado, zoom 1–8 y ajuste completo recuperable', () => {
  const large = boundCamera(document, viewport, { zoom: 100, x: 99999, y: -99999 });
  assert.equal(large.zoom, 8);
  const transform = mapTransform(document, viewport, large);
  assert.ok(transform.left <= 16.00001);
  assert.ok(transform.top + document.height * transform.scale >= viewport.height - 16);
  assert.deepEqual(boundCamera(document, viewport, { zoom: 1, x: 100, y: -200 }), fit);
  assert.deepEqual(zoomMap(document, viewport, large, 0.001), fit);
});

test('selección respeta coordenadas, giro, zoom y orden de superposición', () => {
  const first = { id: 'one', kind: 'rectangle', x: 60, y: 30, width: 20, height: 20, rotation: 45 };
  const second = { ...first, id: 'two' };
  const doc = { ...document, elements: [first, second] };
  const camera = { zoom: 4, x: 10, y: 20 };
  const transform = mapTransform(doc, viewport, camera);
  const point = { x: transform.left + 70 * transform.scale, y: transform.top + 40 * transform.scale };
  assert.equal(pickMapElement(doc, viewport, camera, point), 'two');
  assert.equal(pickMapElement(doc, viewport, camera, { x: 0, y: 0 }), null);
  const narrow = { ...doc, elements: [{ ...first, width: 2, height: 2, rotation: 0 }] };
  const location = mapTransform(narrow, viewport, fit);
  assert.equal(pickMapElement(narrow, viewport, fit, {
    x: location.left + 61 * location.scale + 15, y: location.top + 31 * location.scale,
  }), 'one', 'permite tocar una figura pequeña con un área mínima de 44 px');
});

test('toques simples, pellizco y etiquetas sin figuras ficticias', () => {
  assert.equal(touchFrame([]), null);
  assert.deepEqual(touchFrame([{ locationX: 10, locationY: 20 }]),
    { count: 1, center: { x: 10, y: 20 }, distance: 0 });
  assert.deepEqual(touchFrame([{ locationX: 10, locationY: 20 }, { locationX: 40, locationY: 60 }]),
    { count: 2, center: { x: 25, y: 40 }, distance: 50 });
  assert.equal(mapElementLabel({ kind: 'double_door', label: '' }), 'Puerta doble');
  assert.equal(mapElementLabel({ kind: 'rectangle', label: 'Repisa de entrada' }), 'Repisa de entrada');
  assert.equal(pickMapElement(document, viewport, fit, { x: 160, y: 160 }), null);
});

test('controles de esquina siguen giro y zoom, tienen margen táctil y dejan libre el centro', () => {
  for (const rotation of [0, 30, 45, 90, 270]) {
    for (const zoom of [1, 2, 4]) {
      for (const size of [2, 20]) {
        const element = { id: 'selected', x: 50 - size / 2, y: 50 - size / 2,
          width: size, height: size, rotation };
        const doc = { width: 100, height: 100, elements: [element] };
        const camera = { zoom, x: 0, y: 0 };
        const handles = mapResizeHandles(doc, viewport, camera, element.id);
        assert.equal(handles.length, 4);
        assert.equal(pickMapResizeHandle(doc, viewport, camera, element.id, { x: 160, y: 160 }), null);
        for (const handle of handles) {
          assert.equal(pickMapResizeHandle(doc, viewport, camera, element.id, handle), handle.id);
          assert.equal(pickMapResizeHandle(doc, viewport, camera, element.id,
            { x: handle.x + 8, y: handle.y }), handle.id);
        }
      }
    }
  }
  assert.deepEqual(mapResizeHandles(document, viewport, fit, 'missing'), []);
});

test('editor simplificado tiene dos puntos inferiores y acciones superiores, separados y dentro del visor', () => {
  for (const rotation of [0, 30, 45, 90, 180, 270]) for (const zoom of [1, 2, 8]) for (const size of [1, 20]) {
    const doc = { width: 100, height: 100, elements: [
      { id: 'figure', x: 50 - size / 2, y: 50 - size / 2, width: size, height: size, rotation },
    ] };
    const camera = { zoom, x: 0, y: 0 };
    const handles = mapFigureHandles(doc, viewport, camera, 'figure');
    assert.deepEqual(handles.map(handle => handle.action), ['remove', 'duplicate', 'resize', 'resize']);
    assert.ok(handles[0].y < handles[2].y);
    assert.ok(handles[1].y < handles[3].y);
    for (let i = 0; i < handles.length; i++) {
      const handle = handles[i];
      assert.ok(handle.x >= 24 && handle.x <= viewport.width - 24);
      assert.ok(handle.y >= 24 && handle.y <= viewport.height - 24);
      assert.equal(pickMapResizeHandle(doc, viewport, camera, 'figure', handle, true),
        handle.action === 'resize' ? handle.id : null);
      for (const other of handles.slice(i + 1)) {
        assert.ok(Math.abs(handle.x - other.x) >= 48 || Math.abs(handle.y - other.y) >= 48);
      }
    }
    assert.equal(pickMapResizeHandle(doc, viewport, camera, 'figure', { x: 160, y: 160 }, true), null);
  }
  assert.deepEqual(mapFigureHandles(document, viewport, fit, 'missing'), []);
});
