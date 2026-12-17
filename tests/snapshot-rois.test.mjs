import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { snapshotImageRect, projectSnapshotRois } from '../src/utils/snapshotRois.js';

const frame = { width: 400, height: 300 };
const image = { width: 800, height: 600 };
const roi = { id: 'zone-1', name: 'Producto A', x: 0.25, y: 0.1, w: 0.5, h: 0.4 };

test('proyecta el ROI actual sobre la imagen sin cambiarlo', () => {
  const before = { ...roi };
  assert.deepEqual(projectSnapshotRois([roi], frame, image), [{
    id: roi.id, label: roi.name, left: 100, top: 30, width: 200, height: 120,
  }]);
  assert.deepEqual(roi, before);
});

test('respeta los márgenes de contain para imágenes anchas y verticales', () => {
  assert.deepEqual(snapshotImageRect(frame, { width: 800, height: 400 }),
    { x: 0, y: 50, width: 400, height: 200 });
  assert.deepEqual(projectSnapshotRois([{ ...roi, x: 0, y: 0, w: 1, h: 1 }],
    frame, { width: 300, height: 600 })[0],
  { id: roi.id, label: roi.name, left: 125, top: 0, width: 150, height: 300 });
});

test('recalcula las zonas al cambiar el tamaño de la vista o la foto', () => {
  assert.equal(projectSnapshotRois([roi], { width: 200, height: 150 }, image)[0].width, 100);
  assert.equal(projectSnapshotRois([roi], frame, { width: 300, height: 600 })[0].width, 75);
});

test('sin ROI, dimensiones o geometría válida no inventa recuadros', () => {
  for (const rois of [undefined, null, [], {}, [null], [{ ...roi, w: -1 }],
    [{ ...roi, x: NaN }], [{ ...roi, h: Infinity }], [{ ...roi, x: 0.8 }],
    [{ ...roi, x: null }], [{ ...roi, x: '' }], [{ ...roi, x: false }]]) {
    assert.deepEqual(projectSnapshotRois(rois, frame, image), []);
  }
  for (const size of [null, {}, { width: 0, height: 300 }, { width: Infinity, height: 300 }]) {
    assert.deepEqual(projectSnapshotRois([roi], size, image), []);
    assert.deepEqual(projectSnapshotRois([roi], frame, size), []);
  }
});

test('acepta las coordenadas bbox del editor y etiquetas de respaldo', () => {
  assert.deepEqual(projectSnapshotRois([{ bboxX: '0', bboxY: '0', bboxW: '1', bboxH: '1' }], frame, image),
    [{ id: 0, label: 'Zona 1', left: 0, top: 0, width: 400, height: 300 }]);
});

test('ambas vistas muestran ROI desde la primera foto y después de capturar', () => {
  for (const path of ['CameraDetailScreen.js', 'ShelvesScreen.js']) {
    const source = readFileSync(new URL(`../src/screens/devices/${path}`, import.meta.url), 'utf8');
    assert.match(source, /snapshot \? <CameraSnapshot/);
    assert.match(source, /snapshot=\{snapshot\} branchId=\{branchId\} shelfId=/);
  }
  const source = readFileSync(new URL('../src/components/CameraSnapshot.js', import.meta.url), 'utf8');
  assert.match(source, /deviceAdapter.listRois/);
  assert.match(source, /snapshot.fingerprint, snapshot.capturedAt/);
  assert.match(source, /pointerEvents="none"/);
  assert.match(source, /key=\{snapshot.uri\}/);
  assert.doesNotMatch(source, /saveRois|applyRois|PanResponder/);
});
