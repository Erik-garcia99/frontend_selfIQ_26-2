import test from 'node:test';
import assert from 'node:assert/strict';
import { changeEditor, duplicateMapElement, editorDocument, editorHistory, elementBounds, elementFits,
  elementForMap, MAP_PALETTE, MAP_RESIZE_CORNERS, moveMapElement, newMapElementId, rectangleForMap,
  resizeMapCorner, rotateMapElement, travelEditor } from '../src/utils/mapEditor.js';

const area = { schema_version: 1, width: 100, height: 80, elements: [] };
const fields = { width: '100', height: '80' };
const first = () => rectangleForMap(area, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

test('rectángulo centrado, tamaño relativo e identidad UUID sin modificar el área', () => {
  assert.deepEqual(first(), { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', kind: 'rectangle',
    label: 'Rectángulo 1', x: 40, y: 32, width: 20, height: 16, rotation: 0 });
  assert.equal(area.elements.length, 0);
  assert.match(newMapElementId(), /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i);
  assert.deepEqual(rectangleForMap({ width: 1, height: 1, elements: [] }, 'tiny'),
    { id: 'tiny', kind: 'rectangle', label: 'Rectángulo 1', x: 0, y: 0, width: 1, height: 1, rotation: 0 });
  assert.throws(() => rectangleForMap({ ...area, elements: Array(200).fill(first()) }), /200/);
});

test('todas las formas usan tipos admitidos, caben en áreas pequeñas y permiten colocación sin tocar otras figuras', () => {
  for (const size of [{ width: 1, height: 1 }, { width: 2, height: 100 }, area]) {
    for (const shape of MAP_PALETTE) {
      const document = { ...size, schema_version: 1, elements: [] };
      for (const center of [null, { x: 0, y: 0 }, { x: size.width, y: size.height }]) {
        const element = elementForMap(document, shape.type, center);
        assert.equal(element.kind, shape.kind);
        assert.ok(elementFits(document, element));
        assert.doesNotThrow(() => editorDocument(document,
          { width: String(size.width), height: String(size.height) }, [element]));
        if (['square', 'circle'].includes(shape.type)) assert.equal(element.width, element.height);
      }
      assert.equal(document.elements.length, 0);
    }
  }
  assert.throws(() => elementForMap(area, 'unknown'), /paleta/);
});

test('duplicar conserva geometría e identidad original y acota una copia girada en los bordes', () => {
  for (const rotation of [0, 45, 90, 270]) {
    const element = moveMapElement(area, { ...first(), rotation }, 999, 999);
    const snapshot = structuredClone(element);
    const copy = duplicateMapElement(area, element);
    assert.notEqual(copy.id, element.id);
    assert.equal(copy.rotation, rotation);
    assert.equal(copy.width, element.width);
    assert.ok(elementFits(area, copy));
    assert.deepEqual(element, snapshot);
    assert.equal(copy.label, 'Rectángulo 1 (copia)');
  }
  assert.equal(duplicateMapElement(area, { ...first(), label: 'x'.repeat(80) }).label.length, 80);
  assert.throws(() => duplicateMapElement({ ...area, elements: Array(200).fill(first()) }, first()), /200/);
});

test('arrastrar cualquiera de las esquinas conserva proporción, esquina opuesta, giro y límites', () => {
  const opposite = (element, { sx, sy }) => {
    const angle = element.rotation * Math.PI / 180;
    return { x: element.x + element.width / 2 - sx * element.width / 2 * Math.cos(angle) + sy * element.height / 2 * Math.sin(angle),
      y: element.y + element.height / 2 - sx * element.width / 2 * Math.sin(angle) - sy * element.height / 2 * Math.cos(angle) };
  };
  for (const rotation of [0, 30, 45, 90, 180, 270, 359]) {
    const original = { ...first(), rotation };
    for (const corner of MAP_RESIZE_CORNERS) {
      for (const [dx, dy] of [[5, 3], [-5, -3], [1000, 1000], [-1000, -1000], [1000, -1000]]) {
        const resized = resizeMapCorner(area, original, corner.id, dx, dy);
        assert.ok(elementFits(area, resized));
        const before = opposite(original, corner), after = opposite(resized, corner);
        assert.ok(Math.abs(before.x - after.x) < 1e-7);
        assert.ok(Math.abs(before.y - after.y) < 1e-7);
        assert.equal(resized.id, original.id);
        assert.equal(resized.rotation, rotation);
        assert.ok(Math.abs(resized.width / resized.height - original.width / original.height) < 1e-7);
        assert.doesNotThrow(() => editorDocument(area, fields, [resized]));
      }
    }
  }
  const scaled = resizeMapCorner(area, first(), 'se', 10, 8);
  assert.equal(scaled.width, 30);
  assert.equal(scaled.height, 24);
  assert.equal(scaled.x, first().x);
  assert.equal(scaled.y, first().y);
  const shrunk = resizeMapCorner(area, first(), 'se', -10, -8);
  assert.equal(shrunk.width, 10);
  assert.equal(shrunk.height, 8);
  for (const value of [NaN, Infinity]) {
    const original = first();
    assert.equal(resizeMapCorner(area, original, 'se', value, 1), original);
  }
});

test('historial agrupa gestos, ignora no-op y limita memoria; editar después de deshacer invalida rehacer', () => {
  let history = editorHistory({ count: 0 });
  assert.equal(changeEditor(history, { count: 0 }, 1), history);
  history = changeEditor(history, { count: 1 }, 1);
  history = changeEditor(history, { count: 2 }, 1);
  assert.equal(history.past.length, 1);
  history = travelEditor(history, 'undo');
  assert.equal(history.present.count, 0);
  history = travelEditor(history, 'redo');
  assert.equal(history.present.count, 2);
  history = changeEditor(travelEditor(history, 'undo'), { count: 3 });
  assert.equal(history.future.length, 0);
  for (let count = 4; count < 100; count++) history = changeEditor(history, { count });
  assert.equal(history.past.length, 60);
});

test('giro de 90 grados en ambos sentidos conserva centro, dimensiones e identidad y rechaza salir del área', () => {
  const original = first();
  const snapshot = structuredClone(original);
  const right = rotateMapElement(area, original, 90);
  assert.deepEqual(right, { ...original, rotation: 90 });
  assert.deepEqual(rotateMapElement(area, right, -90), original);
  assert.equal(rotateMapElement(area, original, -90).rotation, 270);
  assert.equal(rotateMapElement(area, { ...original, rotation: 270 }, 90).rotation, 0);
  assert.equal(rotateMapElement(area, { ...original, rotation: 15 }, 90).rotation, 105);
  assert.deepEqual(original, snapshot);
  const edge = { ...original, width: 20, height: 2, x: 0, y: 0, kind: 'window' };
  assert.throws(() => rotateMapElement(area, edge, 90), /No hay espacio.*Muévela/);
  assert.equal(edge.rotation, 0);
});

test('campos editables normalizan números y nombre, sin mutar el original', () => {
  const original = { ...first(), label: '  Entrada  ', width: '20,5', x: '10', rotation: '45' };
  const result = editorDocument(area, fields, [original]);
  assert.equal(result.elements[0].width, 20.5);
  assert.equal(result.elements[0].label, 'Entrada');
  assert.equal(result.elements[0].id, original.id);
  assert.equal(original.width, '20,5');
  assert.equal(original.label, '  Entrada  ');
});

test('rechaza geometría inválida y reducción del área sin recortar ni recolocar silenciosamente', () => {
  for (const patch of [{ x: -1 }, { width: '' }, { height: 0 }, { rotation: 360 },
    { rotation: 'NaN' }, { width: Infinity }, { x: 99 }, { label: 'x'.repeat(81) }]) {
    assert.throws(() => editorDocument(area, fields, [{ ...first(), ...patch }]));
  }
  assert.throws(() => editorDocument(area, { width: '30', height: '30' }, [first()]), /fuera del área/);
  assert.throws(() => editorDocument(area, fields, [{ ...first(), x: 0, y: 0, rotation: 45 }]), /giro/);
});

test('arrastre se mantiene dentro del área incluso con giro y coincide con la validación de guardado', () => {
  for (const rotation of [0, 45, 90, 180, 270, 359]) {
    const element = { ...first(), rotation };
    for (const [x, y] of [[-100, -100], [1000, 1000], [20, 30]]) {
      const moved = moveMapElement(area, element, x, y);
      const bounds = elementBounds(moved);
      assert.ok(bounds.left >= -1e-7 && bounds.top >= -1e-7);
      assert.ok(bounds.right <= area.width + 1e-7 && bounds.bottom <= area.height + 1e-7);
      assert.doesNotThrow(() => editorDocument(area, fields, [moved]));
      assert.equal(moved.id, element.id);
      assert.equal(moved.rotation, rotation);
    }
  }
});

test('figuras giradas tocan las cuatro orillas por su contorno visible, sin margen reservado a controles', () => {
  for (const [width, height] of [[30, 8], [8, 30]]) {
    for (const rotation of [0, 30, 45, 90, 180, 270, 359]) {
      const element = { ...first(), width, height, x: 50 - width / 2, y: 40 - height / 2, rotation };
      for (const [x, y, edge, expected] of [
        [-10000, element.y, 'left', 0], [10000, element.y, 'right', area.width],
        [element.x, -10000, 'top', 0], [element.x, 10000, 'bottom', area.height],
      ]) {
        const moved = moveMapElement(area, element, x, y);
        assert.ok(Math.abs(elementBounds(moved)[edge] - expected) < 1e-7, `${rotation}°: ${edge}`);
        assert.ok(elementFits(area, moved));
        // Los campos muestran la coordenada previa al giro; debe poder
        // normalizarse también como texto negativo al volver a editar.
        assert.doesNotThrow(() => editorDocument(area, fields, [{ ...moved, x: String(moved.x), y: String(moved.y) }]));
        assert.equal(moved.rotation, rotation);
        assert.equal(moved.id, element.id);
      }
    }
  }
});

test('redimensionar junto a la orilla no vuelve a imponer límites de la caja sin girar', () => {
  const element = moveMapElement(area, { ...first(), width: 30, height: 8, x: 35, y: 36, rotation: 90 }, -1000, 36);
  assert.ok(element.x < 0);
  assert.ok(Math.abs(elementBounds(element).left) < 1e-7);
  const grown = resizeMapCorner(area, element, 'ne', -4, 15);
  assert.ok(grown.width > element.width);
  assert.ok(elementFits(area, grown));
  assert.doesNotThrow(() => editorDocument(area, fields, [grown]));
  assert.ok(Math.abs(elementBounds(grown).left) < 1e-7, 'esquina opuesta anclada en el borde');
});
