// Ficha E5 en simulación: no certifica SQL real, role real ni aceptación táctil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const wrap = ({ children }) => React.createElement('div', null, children);
const Pressable = ({ children, onPress, accessibilityLabel }) =>
  React.createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel }, children);
const ui = {
  Info: ({ title, children }) => React.createElement('section', null, title, children),
  Primary: ({ children, onPress }) => React.createElement('button', { onClick: onPress }, children),
};
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness(props, readSheets, guideMocks = {}) {
  const values = [], effects = [], pending = [];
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
    useRef(initial) {
      const key = cursor++;
      if (!(key in values)) values[key] = { current: initial };
      return values[key];
    },
  };
  const filename = fileURLToPath(new URL('../src/components/maps/MapSheet.js', import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
  const modules = {
    react: hooks,
    'react-native': { View: wrap, Text: wrap, ActivityIndicator: wrap, ScrollView: wrap,
      Modal: ({ children, visible }) => visible ? React.createElement('div', null, children) : null,
      Pressable,
      StyleSheet: { create: styles => styles } },
    '../layout': ui,
    '../safeArea': { useSafeInsets: () => ({ bottom: 20 }) },
    '../../theme/colors': { colors: {} },
    '../../theme/home': { homeTokens: {} },
    '../../services/mapService': { mapService: { readSheets } },
    '../../services/guideService': {
      createGuideRequest: guideMocks.create || (async () => ({ id: 'req', status: 'pending' })),
      getGuideRequest: async () => ({ id: 'req', status: 'active' }),
      confirmGuideRequest: guideMocks.confirm || (async () => ({})),
      cancelGuideRequest: guideMocks.cancel || (async () => ({})),
      guideMessage: state => (state?.status === 'active' ? 'Sigue la luz' : 'Activando la guía…'),
      GUIDE_TERMINAL: new Set(['confirmed', 'cancelled', 'expired', 'failed']),
    },
  };
  mod.require = id => id in modules ? modules[id] : require(id);
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  mod._compile(code, filename);
  return {
    props,
    render() {
      cursor = 0; const tree = mod.exports.default(props);
      while (pending.length) pending.shift()();
      return tree;
    },
    refresh() { return mod.exports.default(props); },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

const find = (tree, type, predicate = () => true) => {
  if (!tree || typeof tree !== 'object') return null;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  for (const child of React.Children.toArray(tree.props?.children)) {
    const found = find(child, type, predicate);
    if (found) return found;
  }
  return null;
};
const guideButton = screen => find(screen.render(), Pressable,
  props => props.accessibilityLabel === 'Guiar con luz LED a Leche');

const props = { branchId: 'branch', accessToken: 'token', shelfId: 'shelf' };
const sheet = {
  shelf_name: 'Estante A', location: 'Pasillo 1',
  camera_note: 'Con monitoreo por cámara', guide_note: 'Con guía LED',
  products: [{ id: 'p1', name: 'Leche', zone: 'Zona alta', availability_label: 'Disponible en repisa',
    occupancy_pct: 72, has_guide: true }],
  guide_channels: [{ name: 'Canal 1' }],
};

test('ficha muestra producto, porcentaje y guía sin exponer nodos ni canales internos', async () => {
  const calls = [];
  const screen = harness(props, async params => { calls.push(params); return { items: [sheet] }; });
  screen.render(); await tick();
  const markup = renderToStaticMarkup(screen.render());
  assert.match(markup, /Estante A/);
  assert.match(markup, /Leche · Zona alta/);
  assert.match(markup, /Disponible en repisa/);
  assert.match(markup, /Ocupación: 72 %/);
  assert.match(markup, /Con guía LED/);
  assert.doesNotMatch(markup, /node_id|nodeId|channel/);
  assert.deepEqual(calls, [{ ...props }]);
  screen.unmount();
});

test('sin medición reciente no muestra porcentaje ni agotado', async () => {
  const blank = { ...sheet, camera_note: 'Sin monitoreo por cámara', guide_note: 'Sin guía LED',
    guide_channels: [], products: [{ id: 'p2', name: 'Pan', availability_label: 'Sin información reciente',
      occupancy_pct: null, has_guide: false }] };
  const screen = harness(props, async () => ({ items: [blank] }));
  screen.render(); await tick();
  const markup = renderToStaticMarkup(screen.render());
  assert.match(markup, /Sin monitoreo por cámara/);
  assert.match(markup, /Sin información reciente/);
  assert.doesNotMatch(markup, /Ocupación|0 %/);
  screen.unmount();
});

test('actualizar ficha repite la consulta manualmente', async () => {
  const calls = [];
  const screen = harness(props, async () => { calls.push(1); return { items: [sheet] }; });
  screen.render(); await tick();
  find(screen.render(), ui.Primary).onPress();
  screen.render(); await tick();
  assert.equal(calls.length, 2);
  screen.unmount();
});

test('la guía LED se activa desde la ficha y se puede confirmar', async () => {
  const creates = [], confirms = [];
  const screen = harness(props, async () => ({ items: [sheet] }), {
    create: async params => { creates.push(params); return { id: 'req', status: 'pending' }; },
    confirm: async params => { confirms.push(params); return {}; },
  });
  screen.render(); await tick();
  assert.ok(guideButton(screen));
  guideButton(screen).onPress();
  screen.render(); await tick();
  assert.deepEqual(creates, [{ branchId: 'branch', productId: 'p1', accessToken: 'token' }]);
  assert.match(renderToStaticMarkup(screen.render()), /Sigue la luz|Guía LED/);
  find(screen.render(), ui.Primary,
    props => React.Children.toArray(props.children).join('') === 'Ya lo encontré').onPress();
  await tick();
  assert.deepEqual(confirms, [{ branchId: 'branch', requestId: 'req', accessToken: 'token' }]);
  screen.unmount();
});

test('sin LED no aparece la opción de activar guía', async () => {
  const noGuide = { ...sheet, products: [{ ...sheet.products[0], has_guide: false }] };
  const screen = harness(props, async () => ({ items: [noGuide] }));
  screen.render(); await tick();
  assert.equal(guideButton(screen), null);
  assert.match(renderToStaticMarkup(screen.render()), /Sin guía LED/);
  screen.unmount();
});

test('un canal ocupado explica el fallo sin prometer que la luz encendió', async () => {
  const screen = harness(props, async () => ({ items: [sheet] }), {
    create: async () => { const error = new Error('ocupado'); error.status = 409; throw error; },
  });
  screen.render(); await tick();
  guideButton(screen).onPress();
  screen.render(); await tick();
  assert.match(renderToStaticMarkup(screen.render()), /está en uso/);
  screen.unmount();
});

test('error y respuesta tardía después de desmontar no cambian la ficha', async () => {
  let finish;
  const screen = harness(props, () => new Promise(resolve => { finish = resolve; }));
  screen.render();
  screen.unmount();
  finish({ items: [sheet] });
  await tick();
  assert.doesNotMatch(renderToStaticMarkup(screen.render()), /Leche/);
});
