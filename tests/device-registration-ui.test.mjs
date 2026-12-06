import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as registrationFlow from '../src/screens/devices/deviceRegistrationFlow.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
let hooks, context, gateways, shelves, alerts;
const wrap = tag => function NativeWrapper({ children }) { return React.createElement(tag, null, children); };
const native = {
  View: wrap('div'), Text: wrap('span'), ScrollView: wrap('main'),
  KeyboardAvoidingView: wrap('div'), ActivityIndicator: () => null, Platform: { OS: 'ios' },
  Alert: { alert: (...args) => alerts.push(args) },
  Pressable: ({ children, onPress, disabled, accessibilityLabel }) => React.createElement('button', { onClick: onPress, disabled, 'aria-label': accessibilityLabel }, children),
};
function load(relative) {
  const filename = fileURLToPath(new URL(`../src/${relative}.js`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return { ...React, ...hooks };
    if (id === 'react-native') return native;
    if (id === './DeviceUI') return {
      useDevices: () => context, useData: operation => operation === 'listShelves' ? shelves : gateways,
      deviceLabel: device => device?.name || 'Equipo',
      statusLabel: device => device.online === true ? 'Conectado' : device.online === false ? 'Sin conexión' : 'Sin información de conexión',
    };
    if (id === './DevicesUI') return {
      DevicesAction: ({ children, onPress, disabled, loading, loadingLabel }) => React.createElement('button', { onClick: onPress, disabled: disabled || loading }, loading ? loadingLabel : children),
      DevicesNotice: ({ title, children }) => React.createElement('section', null, title, children),
      DevicesSection: ({ title, children }) => React.createElement('section', null, title, children),
      DeviceField: ({ label, value }) => React.createElement('input', { 'aria-label': label, value, readOnly: true }),
    };
    if (id === './deviceRegistrationFlow') return registrationFlow;
    if (id === './DeviceRegistrationUI') return load('screens/devices/DeviceRegistrationUI');
    if (id.endsWith('/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
    if (id.endsWith('/layout')) return { BottomNav: ({ disabled }) => React.createElement('button', { disabled }, 'Tienda') };
    if (id.endsWith('/account')) return { AccountIcon: () => null };
    if (/\/(CloudOffIcon|ArrowUpRight)$/.test(id)) return { __esModule: true, default: () => null };
    if (id.includes('/theme/')) return {
      homeTokens: {}, shelvesStyles: {}, registrationStyles: {},
    };
    return require(id);
  };
  mod._compile(transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  }).code, filename);
  return mod.exports;
}
function harness(data = [{ id: 'g1', name: 'Principal', online: true }], override = {}, handlers = {}) {
  let cursor = 0;
  const values = [], effects = [], calls = [], routes = [];
  alerts = [];
  gateways = { loading: false, data, error: '', reload: () => calls.push('reload'), ...override };
  shelves = { loading: false, data: [{ id: 'shelf1', name: 'Bebidas', productCount: 2, cameraNodeId: null }], error: '', reload: () => calls.push('reload-shelves') };
  context = {
    branchId: 'b1', branches: [{ id: 'b1', name: 'Mi tienda' }],
    request: async (operation, payload) => {
      calls.push([operation, payload]);
      if (handlers[operation]) return handlers[operation](payload);
      if (operation === 'startDiscovery') return { id: 's1' };
      if (operation === 'getDiscovery') return { id: 's1', status: 'completed', devices: [{ id: 'c1', type: 'camera', name: 'Cámara', displayCode: 'AB12' }] };
      if (operation === 'registerDevice') return { id: payload.deviceId, type: 'camera', name: payload.name, location: payload.location };
      if (operation === 'getDeviceShelf') return null;
      if (operation === 'linkShelf') return { id: payload.shelfId, name: 'Bebidas', cameraNodeId: payload.deviceId };
      if (operation === 'stopDiscovery') return { id: payload.discoveryId, status: 'stopped' };
    },
    setGateway: value => { context.gateway = value; },
    selectDevice: value => { context.device = value; },
    setResult: value => { context.result = value; },
  };
  hooks = {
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
    useEffect(callback, deps) {
      const index = cursor++;
      if (!values[index] || deps.some((value, i) => value !== values[index].deps[i])) {
        effects.push(() => { values[index]?.cleanup?.(); values[index] = { deps, cleanup: callback() }; });
      }
    },
  };
  const Screen = load('screens/devices/AddDeviceScreen').default;
  function element() {
    cursor = 0;
    const outer = Screen({ go: route => routes.push(route) });
    const tree = outer.type(outer.props);
    effects.splice(0).forEach(effect => effect());
    return tree;
  }
  function find(predicate, node = element()) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (typeof node.type === 'function') return find(predicate, node.type(node.props));
    for (const child of React.Children.toArray(node.props.children)) {
      const match = find(predicate, child);
      if (match) return match;
    }
    return null;
  }
  return {
    calls, routes,
    setShelves: value => { shelves = { ...shelves, ...value }; },
    html: () => renderToStaticMarkup(element()),
    field: label => find(node => node.props.label === label && node.props.onChangeText),
    action: label => {
      const node = find(node => node.props.onPress && (node.props.children === label || node.props.accessibilityLabel === label));
      assert.ok(node, `Falta ${label}`);
      return node;
    },
    dispose: () => values.forEach(value => value?.cleanup?.()),
  };
}
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };

test('R10 vista inicial muestra pasos, tienda real y un principal sin elección extra', () => {
  const h = harness();
  const html = h.html();
  for (const text of ['Agregar equipo', 'Buscar', 'Elegir', 'Agregar', 'Mi tienda', 'Conecta tu equipo', 'Principal', 'Buscar equipos']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /gateway|nodo|próximamente|Elige el equipo principal/);
  assert.equal(h.calls.length, 0);
  h.dispose();
});

test('R10 carga, error, sin principal y desconexión no fingen disponibilidad', () => {
  for (const [data, override, expected] of [
    [[], { loading: true }, 'Cargando equipos'],
    [[], { error: 'HTTP privado' }, 'No pudimos cargar'],
    [[], {}, 'Falta el equipo principal'],
    [[{ id: 'g1', name: 'Principal', online: false }], {}, 'Sin conexión'],
    [[{ id: 'g1', name: 'Principal' }], {}, 'Sin información de conexión'],
  ]) {
    const h = harness(data, override);
    assert.match(h.html(), new RegExp(expected));
    assert.doesNotMatch(h.html(), /HTTP privado/);
    if (data[0]?.online === false) assert.equal(h.action('Buscar equipos').props.disabled, true);
    h.dispose();
  }
});

test('R10 varios principales requieren una selección explícita', async () => {
  const h = harness([{ id: 'g1', name: 'Principal A' }, { id: 'g2', name: 'Principal B' }]);
  assert.match(h.html(), /Elige el equipo principal/);
  assert.equal(h.action('Buscar equipos').props.disabled, true);
  // La opción comunica su estado de selección con rol radio.
  const source = readFileSync(new URL('../src/screens/devices/DeviceRegistrationUI.js', import.meta.url), 'utf8');
  assert.match(source, /accessibilityRole="radio"/);
  assert.match(source, /checked: selected/);
  h.action('Principal B').props.onPress();
  assert.equal(h.action('Buscar equipos').props.disabled, false);
  h.action('Buscar equipos').props.onPress();
  await flush();
  assert.deepEqual(h.calls[0], ['startDiscovery', { gatewayId: 'g2' }]);
  h.dispose();
});

test('R10 recorrido de cámara completo: búsqueda, validación, registro y detalle sin pantallas de espera', async () => {
  const h = harness();
  h.html();
  h.action('Buscar equipos').props.onPress();
  assert.match(h.html(), /Preparando búsqueda/);
  await flush();
  assert.match(h.html(), /Elige el equipo que encendiste/);
  assert.deepEqual(h.routes, []);
  h.action('Elegir Cámara, AB12').props.onPress();
  assert.match(h.html(), /Nombre del equipo/);
  assert.match(h.html(), /Bebidas/);
  assert.doesNotMatch(h.html(), /Ubicación/);
  h.field('Nombre del equipo').props.onChangeText('');
  h.action('Agregar equipo').props.onPress();
  assert.match(h.html(), /Escribe un nombre/);
  h.field('Nombre del equipo').props.onChangeText('Cámara entrada');
  h.action('Agregar equipo').props.onPress();
  assert.match(h.html(), /Agregando equipo/);
  await flush();
  assert.match(h.html(), /Equipo agregado/);
  assert.deepEqual(h.routes, []);
  h.action('Ver equipo').props.onPress();
  assert.deepEqual(h.routes, ['camera-detail']);
  assert.equal(context.device.name, 'Cámara entrada');
  assert.equal(context.result.location, undefined);
  assert.match(h.html(), /Estante: Bebidas/);
  h.dispose();
});

test('R10 salir con borrador pide confirmación y permite seguir editando', async () => {
  const h = harness();
  h.html(); h.action('Buscar equipos').props.onPress(); await flush();
  h.action('Elegir Cámara, AB12').props.onPress();
  h.field('Nombre del equipo').props.onChangeText('Cámara pasillo');
  h.action('Volver a Equipos').props.onPress();
  assert.deepEqual(h.routes, []);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0][2][0].text, 'Seguir editando');
  alerts[0][2][1].onPress();
  assert.deepEqual(h.routes, ['devices']);
  h.dispose();
});

test('R10 estantes ocupados o sin productos no se pueden elegir ni registrar', async () => {
  const h = harness();
  h.setShelves({ data: [
    { id: 'busy', name: 'Estante ocupado', cameraNodeId: 'otra', productCount: 2 },
    { id: 'empty', name: 'Estante vacío', cameraNodeId: null, productCount: 0 },
  ] });
  h.html(); h.action('Buscar equipos').props.onPress(); await flush();
  h.action('Elegir Cámara, AB12').props.onPress();
  assert.equal(h.action('Estante ocupado').props.disabled, true);
  assert.equal(h.action('Estante vacío').props.disabled, true);
  h.action('Agregar equipo').props.onPress();
  assert.match(h.html(), /Elige un estante disponible/);
  assert.equal(h.calls.some(([op]) => op === 'registerDevice'), false);
  h.dispose();
});

test('R10 permite elegir entre estantes reales y continuar a configurar zonas', async () => {
  const h = harness();
  h.setShelves({ data: [
    { id: 's1', name: 'Primer estante', cameraNodeId: null, productCount: 1 },
    { id: 's2', name: 'Segundo estante', cameraNodeId: null, productCount: 1 },
  ] });
  h.html(); h.action('Buscar equipos').props.onPress(); await flush();
  h.action('Elegir Cámara, AB12').props.onPress();
  h.action('Agregar equipo').props.onPress();
  assert.match(h.html(), /Elige un estante disponible/);
  h.action('Segundo estante').props.onPress();
  h.action('Agregar equipo').props.onPress(); await flush();
  assert.deepEqual(h.calls.find(([op]) => op === 'linkShelf'), ['linkShelf', { deviceId: 'c1', shelfId: 's2' }]);
  h.action('Configurar zonas').props.onPress();
  assert.deepEqual(h.routes, ['shelf-zones']);
  assert.equal(context.device.id, 'c1');
  h.dispose();
});

test('R10 error o carga de estantes no registra cámara y ofrece actualización', async () => {
  for (const state of [{ loading: true, data: [] }, { error: 'SQL privado', data: [] }, { data: [] }]) {
    const h = harness();
    h.setShelves(state);
    h.html(); h.action('Buscar equipos').props.onPress(); await flush();
    h.action('Elegir Cámara, AB12').props.onPress();
    h.action('Agregar equipo').props.onPress();
    assert.equal(h.calls.some(([op]) => op === 'registerDevice'), false);
    assert.doesNotMatch(h.html(), /SQL privado|Ubicación/);
    h.action('Actualizar estantes').props.onPress();
    assert.ok(h.calls.includes('reload-shelves'));
    h.dispose();
  }
});

test('R10 fallo parcial mantiene la cámara registrada y reintenta solo el estante', async () => {
  let failing = true;
  const h = harness(undefined, {}, {
    linkShelf: payload => {
      if (failing) throw new Error('red');
      return { id: payload.shelfId, name: 'Bebidas', cameraNodeId: payload.deviceId };
    },
  });
  h.html(); h.action('Buscar equipos').props.onPress(); await flush();
  h.action('Elegir Cámara, AB12').props.onPress();
  h.action('Agregar equipo').props.onPress(); await flush();
  assert.match(h.html(), /cámara ya está agregada/);
  assert.equal(h.field('Nombre del equipo').props.editable, false);
  assert.deepEqual(h.routes, []);
  failing = false;
  h.action('Asociar estante').props.onPress(); await flush();
  assert.match(h.html(), /Equipo agregado/);
  assert.equal(h.calls.filter(([op]) => op === 'registerDevice').length, 1);
  h.dispose();
});
