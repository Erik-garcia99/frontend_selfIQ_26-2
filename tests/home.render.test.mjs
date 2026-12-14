import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const cache = new Map();
const branch = { id: 'shop-a', name: 'Tienda Centro' };
const reading = {
  branchId: branch.id, branches: [branch], loading: false, error: '',
  stale: false, refresh: () => {}, selectBranch: () => {}, data: null,
};

function loadSource(filename) {
  if (cache.has(filename)) return cache.get(filename).exports;
  const mod = new Module(filename);
  cache.set(filename, mod);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react-native') return require('react-native-web');
    if (id === 'react-native-svg') return { __esModule: true, default: 'svg', Path: 'path' };
    if (!id.startsWith('.')) return require(id);
    let path = resolve(dirname(filename), id);
    if (!extname(path)) path += '.js';
    if (path.endsWith('/context/DeviceContext.js')) return {
      useDevices: () => ({ branchId: branch.id, branches: [branch] }),
    };
    if (path.endsWith('/context/AuthContext.js')) return { useAuth: () => ({ user: { role: 'owner' } }) };
    if (path.endsWith('/utils/useAlertBadge.js')) return { useAlertBadge: () => ({ count: 0, markSeen: () => {} }) };
    if (path.endsWith('/utils/useTemperature.js')) return { useTemperature: () => reading };
    if (path.endsWith('/utils/useOccupancy.js')) return { useOccupancy: () => reading };
    if (path.endsWith('/utils/useShelfStates.js')) throw new Error('Inicio ya no debe consultar el estado de repisas');
    if (path.endsWith('/components/safeArea.js')) return { useSafeInsets: () => ({ bottom: 0 }) };
    if (/\.(png|jpg|jpeg)$/.test(path)) return { uri: 'test-asset.png', width: 24, height: 24 };
    return loadSource(path);
  };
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

const { default: HomeScreen, HomeView, HomeReadingsView, QuickTile } = loadSource(
  fileURLToPath(new URL('../src/screens/home/HomeScreen.js', import.meta.url)),
);
const render = (component, props = {}) => renderToStaticMarkup(React.createElement(component, props));
const occupancyData = {
  branch_id: branch.id, occupancy: 24, status: 'ok', measured_at: '2026-12-03T12:00:00Z',
  age_seconds: 0, stale_after_seconds: 20,
};
const readings = (overrides = {}) => render(HomeReadingsView, {
  branchId: branch.id, telemetry: reading,
  occupancy: { ...reading, ...overrides },
});

test('Inicio conserva navegación sin resúmenes ficticios ni jerga', () => {
  const html = render(HomeScreen, { go: () => {} });
  for (const label of ['Inicio', 'Tienda Centro', 'Estantes', 'Ver mapa', 'Equipos', 'Alertas', 'Tienda', 'Cuenta']) {
    assert.ok(html.includes(label), label);
  }
  for (const label of ['Sin alertas', 'Inventario', 'Operativo', 'Hola,', 'HTTP', 'Gateway', 'Nodo']) {
    assert.equal(html.includes(label), false, label);
  }
});

test('sin tienda se pide elegirla, sin inventar lecturas', () => {
  const html = render(HomeView, { user: { role: 'owner' }, go: () => {} });
  assert.ok(html.includes('Elige una tienda'));
  assert.equal(html.includes('Personas en la tienda'), false);
});

test('personal sin permisos no recibe el acceso a equipos', () => {
  const html = render(HomeView, { user: { role: 'employee' }, go: () => {}, branchId: branch.id });
  assert.equal(html.includes('Equipos'), false);
  assert.ok(html.includes('Cuenta'));
});

test('lectura válida muestra valor y fecha sin afirmar que el aforo sea adecuado', () => {
  const html = readings({ data: occupancyData });
  assert.ok(html.includes('24'));
  assert.ok(html.includes('Última lectura:'));
  assert.equal(html.includes('Disponible'), false);
});

test('cero es una lectura válida, no ausencia de información', () => {
  assert.ok(readings({ data: { ...occupancyData, occupancy: 0 } }).includes('Última lectura:'));
});

test('distingue carga, error, lectura antigua y ausencia de datos', () => {
  assert.ok(readings({ loading: true }).includes('Consultando…'));
  const error = readings({ error: 'HTTP 500 https://private.invalid' });
  assert.ok(error.includes('Sin conexión'));
  assert.equal(error.includes('private.invalid'), false);
  const stale = readings({ data: occupancyData, stale: true });
  assert.ok(stale.includes('Sin actualizar'));
  assert.equal(stale.includes('Última lectura:'), false);
  assert.ok(stale.includes('d="M5 12h2"'));
  for (const data of [
    null, { ...occupancyData, occupancy: -1 }, { ...occupancyData, status: 'invalid' },
    { ...occupancyData, status: 'no_data' }, { ...occupancyData, branch_id: 'shop-b' },
  ]) {
    const html = readings({ data });
    assert.ok(html.includes('Sin información reciente'));
    assert.equal(html.includes('Última lectura:'), false);
  }
});

test('Actualizar mantiene la acción de consulta existente', () => {
  let calls = 0;
  const tree = HomeReadingsView({
    branchId: branch.id, telemetry: reading,
    occupancy: { ...reading, refresh: () => { calls += 1; } },
  });
  function visit(node) {
    if (!React.isValidElement(node)) return;
    if (node.props.accessibilityLabel === 'Actualizar personas en la tienda') node.props.onPress();
    React.Children.forEach(node.props.children, visit);
  }
  visit(tree);
  assert.equal(calls, 1);
});

test('los accesos compactos ejecutan su acción sin un paso intermedio', () => {
  const destinations = [];
  for (const route of ['alerts', 'devices', 'panel', 'settings']) {
    const tile = QuickTile({ title: route, onPress: () => destinations.push(route) });
    assert.equal(tile.props.accessibilityRole, 'button');
    tile.props.onPress();
  }
  assert.deepEqual(destinations, ['alerts', 'devices', 'panel', 'settings']);
});

test('la barra de Inicio conserva destinos y selección con su nueva apariencia', () => {
  const { Nav } = loadSource(fileURLToPath(new URL('../src/components/ui.js', import.meta.url)));
  const { BottomNav } = loadSource(fileURLToPath(new URL('../src/components/layout.js', import.meta.url)));
  const destinations = [];
  const wrapper = Nav({ active: 'home', go: route => destinations.push(route), appearance: 'home' });
  assert.equal(wrapper.type, BottomNav);
  const nav = BottomNav(wrapper.props);
  const buttons = React.Children.toArray(nav.props.children);
  assert.equal(buttons.length, 4);
  for (const [index, button] of buttons.entries()) {
    assert.equal(button.props.accessibilityState.selected, index === 0);
    button.props.onPress();
  }
  assert.deepEqual(destinations, ['home', 'panel', 'alerts', 'settings']);
  const original = BottomNav(Nav({ active: 'home', go: () => {} }).props);
  assert.notDeepEqual(original.props.style, nav.props.style);
});

test('Inicio usa la identidad de marca y un encabezado breve, sin datos de ejemplo', () => {
  const html = render(HomeScreen, { go: () => {} });
  for (const label of ['SelfIQ', 'Tu tienda,', 'a simple vista.', 'A mano']) {
    assert.ok(html.includes(label), label);
  }
  assert.equal(html.includes('24 personas'), false);
  assert.equal(html.includes('Sin alertas'), false);
});

test('las flechas usan los trazos SVG compartidos, no caracteres de la fuente', () => {
  const html = render(HomeScreen, { go: () => {} });
  assert.equal(html.includes('↗'), false);
  assert.equal((html.match(/d="M17 7l-10 10"/g) || []).length, 5);
  assert.equal((html.match(/d="M8 7l9 0l0 9"/g) || []).length, 5);
  assert.ok(html.includes('stroke-linecap="round"'));
  assert.ok(html.includes('width="18" height="18"'));
});

test('no hay cifras de sustitución: sin lectura se muestran tres rayas en ambas mediciones', () => {
  const html = readings();
  for (const path of ['M5 12h2', 'M17 12h2', 'M11 12h2']) {
    assert.equal((html.match(new RegExp(`d="${path}"`, 'g')) || []).length, 2);
  }
  assert.equal(html.includes('— °C'), false);
  assert.equal(html.includes('Última lectura:'), false);
});

test('temperatura muestra solo una lectura reciente y oculta valores viejos, erróneos o ajenos', () => {
  const temperature = loadSource(fileURLToPath(new URL('../src/components/TemperatureIndicator.js', import.meta.url))).default;
  const data = {
    branch_id: branch.id, temperature_c: 23.5, measured_at: occupancyData.measured_at,
    status: 'ok', age_seconds: 0, stale_after_seconds: 90,
  };
  const show = overrides => render(temperature, {
    appearance: 'home', telemetry: { ...reading, data, ...overrides },
  });
  assert.ok(show({}).includes('23.5 °C'));
  for (const override of [
    { stale: true }, { error: 'HTTP 500' }, { data: { ...data, status: 'stale' } },
    { data: { ...data, age_seconds: 90 } }, { data: { ...data, status: 'no_data' } },
    { data: { ...data, branch_id: 'other-shop' } },
  ]) {
    const html = show(override);
    assert.equal(html.includes('23.5'), false);
    assert.ok(html.includes('d="M5 12h2"'));
  }
});

test('Inicio no muestra un resumen de estantes debajo de temperatura y conserva su atajo', () => {
  const html = render(HomeScreen, { go: () => {} });
  assert.equal((html.match(/>Estantes</g) || []).length, 1);
  for (const text of ['Estantes:', 'zona por revisar', 'zonas por revisar', 'Sin zonas configuradas', 'Hay lecturas pendientes']) {
    assert.equal(html.includes(text), false, text);
  }
});

test('Inicio ofrece los cuatro atajos acordados para quien puede administrar equipos', () => {
  const destinations = [];
  const tree = HomeView({ user: { role: 'owner' }, branchId: branch.id, go: (route, params) => destinations.push([route, params]) });
  function visit(node) {
    if (!React.isValidElement(node)) return;
    if (node.type === QuickTile) node.props.onPress();
    React.Children.forEach(node.props.children, visit);
  }
  visit(tree);
  assert.deepEqual(destinations, [
    ['shelves', { back: 'home' }], ['map-published', { back: 'home' }],
    ['devices', undefined], ['alerts', undefined],
  ]);
});
