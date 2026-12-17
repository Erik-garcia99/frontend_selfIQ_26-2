import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { projectSnapshotRois } from '../src/utils/snapshotRois.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const photo = { uri: 'photo-a', fingerprint: 'a', capturedAt: '2026-12-16T12:00:00Z' };
const roi = { id: 'r1', name: 'Agua', x: 0.25, y: 0.1, w: 0.5, h: 0.4 };

// Execute the real component, with only native primitives and HTTP replaced.
function harness(listRois) {
  const instances = new Map();
  let current, cursor, effects = [], writes = 0;
  const hooks = {
    useState(initial) {
      const owner = current, index = cursor++;
      if (!(index in owner)) owner[index] = initial;
      return [owner[index], value => { owner[index] = value; writes++; }];
    },
    useEffect(run, dependencies) {
      const owner = current, index = cursor++;
      const previous = owner[index];
      if (previous && dependencies.every((value, i) => Object.is(value, previous.dependencies[i]))) return;
      previous?.cleanup?.();
      const effect = { dependencies };
      owner[index] = effect;
      effects.push(() => { effect.cleanup = run(); });
    },
  };
  const { code } = transformSync(readFileSync(new URL('../src/components/CameraSnapshot.js', import.meta.url), 'utf8'), {
    babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(id => {
    if (id === 'react') return hooks;
    if (id === 'react-native') return {
      Image: 'Image', Text: 'Text', View: 'View',
      StyleSheet: { create: value => value, absoluteFill: { position: 'absolute' } },
    };
    if (id.endsWith('/deviceAdapter')) return { deviceAdapter: { listRois } };
    if (id.endsWith('/snapshotRois')) return { projectSnapshotRois };
    if (id.endsWith('/cameraZones')) return { cameraZonesStyles: { zone: {}, zoneLabel: {} } };
    if (id.endsWith('/home')) return { homeTokens: { primary: 'navy', text: 'navy', surface: 'white' } };
    return require(id);
  }, mod, mod.exports);
  let props = {
    snapshot: photo, branchId: 'b1', shelfId: 's1', accessToken: 'test',
    accessibilityLabel: 'Foto del estante',
  };
  function render(next = {}) {
    props = { ...props, ...next };
    const nodes = [];
    function visit(node, path) {
      if (!React.isValidElement(node)) return;
      const identity = `${path}:${node.key || ''}:${node.type.name || node.type}`;
      if (typeof node.type === 'function') {
        if (!instances.has(identity)) instances.set(identity, []);
        current = instances.get(identity); cursor = 0;
        visit(node.type(node.props), identity);
      } else {
        nodes.push(node);
        React.Children.forEach(node.props.children, (child, index) => visit(child, `${identity}/${index}`));
      }
    }
    visit(React.createElement(mod.exports.default, props), 'root');
    const pending = effects; effects = [];
    pending.forEach(run => run());
    return nodes;
  }
  function loadImage(width = 800, height = 600) {
    let nodes = render();
    nodes.find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 400, height: 300 } } });
    nodes.find(node => node.type === 'Image').props.onLoad({ nativeEvent: { source: { width, height } } });
    return render();
  }
  return {
    render, loadImage,
    unmount() {
      for (const owner of instances.values()) {
        for (const state of owner) state?.cleanup?.();
      }
    },
    get writes() { return writes; },
  };
}
const boxes = nodes => nodes.filter(node => Array.isArray(node.props.style) &&
  node.props.style[2]?.left != null);

test('la primera foto dibuja las zonas guardadas al cargar sus dimensiones', async () => {
  const requests = [];
  const h = harness(async params => { requests.push(params); return { rois: [roi] }; });
  h.render(); await flush();
  const nodes = h.loadImage();
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0], { branchId: 'b1', shelfId: 's1', accessToken: 'test' });
  assert.equal(boxes(nodes).length, 1);
  assert.deepEqual(boxes(nodes)[0].props.style[2], { left: 100, top: 30, width: 200, height: 120 });
  assert.match(nodes.find(node => node.type === 'Image').props.accessibilityLabel, /Agua/);
  assert.ok(nodes.some(node => node.props.pointerEvents === 'none'));
});

test('sin zonas o estante conserva la foto sin recuadros', async () => {
  let requests = 0;
  const h = harness(async () => { requests++; return { rois: [] }; });
  h.render({ shelfId: null }); await flush();
  assert.equal(requests, 0);
  assert.equal(boxes(h.loadImage()).length, 0);
  h.render({ shelfId: 's1' }); await flush();
  assert.equal(requests, 1);
  const nodes = h.render();
  assert.equal(boxes(nodes).length, 0);
  assert.equal(nodes.find(node => node.type === 'Image').props.source.uri, photo.uri);
});

test('otra foto recarga el ROI actual y no reutiliza las dimensiones anteriores', async () => {
  let requests = 0;
  const h = harness(async () => ({ rois: [{ ...roi, name: `Zona ${++requests}` }] }));
  h.render(); await flush(); h.loadImage();
  assert.equal(boxes(h.render()).length, 1);
  const nodes = h.render({ snapshot: { ...photo, uri: 'photo-b', fingerprint: 'b' } });
  assert.equal(boxes(nodes).length, 0);
  await flush();
  assert.equal(requests, 2);
  const updated = h.loadImage(300, 600);
  assert.equal(boxes(updated)[0].props.style[2].width, 75);
  assert.match(updated.find(node => node.type === 'Image').props.accessibilityLabel, /Zona 2/);
});

test('ignora respuestas de otro estante y después de desmontar', async () => {
  const pending = [];
  const h = harness(() => new Promise(resolve => pending.push(resolve)));
  h.render();
  h.render({ shelfId: 's2' });
  pending[0]({ rois: [roi] }); await flush();
  assert.equal(boxes(h.loadImage()).length, 0);
  pending[1]({ rois: [{ ...roi, name: 'Estante nuevo' }] }); await flush();
  assert.equal(boxes(h.render()).length, 1);
  h.render({ shelfId: 's3' });
  h.unmount();
  const before = h.writes;
  pending[2]({ rois: [roi] }); await flush();
  assert.equal(h.writes, before);
});

test('el fallo de ROI no oculta la foto y el fallo de imagen quita las zonas', async () => {
  const h = harness(async () => { throw new Error('offline'); });
  h.render(); await flush();
  const nodes = h.loadImage();
  assert.ok(nodes.some(node => node.props.children === 'No pudimos cargar las zonas.'));
  assert.equal(nodes.find(node => node.type === 'Image').props.source.uri, photo.uri);
  assert.equal(boxes(nodes).length, 0);

  let failures = 0;
  const loaded = harness(async () => ({ rois: [roi] }));
  loaded.render({ onError: () => { failures++; } }); await flush();
  const image = loaded.loadImage().find(node => node.type === 'Image');
  image.props.onError({ nativeEvent: { error: 'decode' } });
  assert.equal(failures, 1);
  assert.equal(boxes(loaded.render()).length, 0);
});
