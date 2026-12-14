import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');

const gateways = [{ id: 'gw1', name: 'Equipo principal Centro', online: true }];
const devices = [
  { id: 'd1', name: 'Cámara pasillo 2', type: 'camera', online: false, location: 'Pasillo 2', displayCode: 'NODO-A1' },
  { id: 'd2', name: 'Cámara caja', type: 'camera', online: true, location: 'Caja' },
  { id: 'd3', name: 'Control de aforo entrada', type: 'occupancy', online: null },
  { id: 'd4', name: 'Sensor de ambiente', type: 'environment', online: true },
  { id: 'd5', name: 'Guía pasillo 1', type: 'guide', online: true },
  { id: 'd6', name: 'Guía pasillo 3', type: 'guide', online: false },
];
let selectedGateway = null;
let selectedDevice = null;
let branchId = 'shop-a';
let loadingBranches = false;
let branchError = '';
let listState = {};
let mutations = [];
let reloads = 0;
let mutateAction = async (operation, payload) => { mutations.push([operation, payload]); return { id: 'ok', name: 'Nombre guardado' }; };
let hooks = null;

const ui = {
  useDevices: () => ({
    branchId, loadingBranches, branchError,
    gateway: selectedGateway, setGateway: value => { selectedGateway = value; },
    selectDevice: value => { selectedDevice = value; },
    reloadBranches: () => { reloads += 1; },
    mutate: (...args) => mutateAction(...args),
  }),
  useData: (operation, payload = {}) => ({
    loading: false, error: '', data: operation === 'listGateways' ? gateways
      : operation === 'listDevices' ? (payload.gatewayId ? devices.filter(d => d.id === 'd1') : devices)
        : operation === 'getGateway' ? selectedGateway : null,
    reload: () => { reloads += 1; },
    ...(operation === 'listGateways' || operation === 'listDevices' || operation === 'getGateway' ? listState : {}),
  }),
  deviceLabel: device => device?.name || ({ guide: 'Guía de luces', occupancy: 'Control de aforo', camera: 'Cámara', environment: 'Sensor ambiental' }[device?.type]) || 'Dispositivo',
  statusLabel: device => device?.online === true ? 'Conectado' : device?.online === false ? 'Sin conexión' : 'Sin información de conexión',
};

function load(name, all = false) {
  const filename = fileURLToPath(new URL(`../src/screens/devices/${name}.js`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === './DeviceUI') return ui;
    if (id === './DevicesUI') return load('DevicesUI', true);
    if (id === '../../theme/devicesList') return load('../../theme/devicesList', true);
    if (id === '../../theme/shelves') return load('../../theme/shelves', true);
    if (id === './shelves') return load('../../theme/shelves', true);
    if (id === './home' || id === '../../theme/home') return load('../../theme/home', true);
    if (id === '../../components/layout') return { BottomNav: () => React.createElement('nav', null, 'Inicio · Tienda · Alertas · Cuenta') };
    if (id === '../../components/account') return { AccountIcon: () => null };
    if (id === '../../components/BranchSwitcher') return { __esModule: true, default: () => React.createElement('button', null, 'Cambiar tienda') };
    if (id === '../../components/ArrowUpRight') return { __esModule: true, default: () => React.createElement('svg', { 'data-arrow': true }) };
    if (id === '../../components/CloudOffIcon') return { __esModule: true, default: () => React.createElement('svg', { 'data-cloud-off': true }) };
    if (id === '../../components/safeArea') return { useSafeInsets: () => ({ bottom: 0 }) };
    if (id === 'react') return hooks ? { ...React, ...hooks } : React;
    if (id === 'react-native') return rn;
    if (id === '../../utils/errorMessages') return { describeError: error => ({ message: error.message }) };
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
  return all ? mod.exports : mod.exports.default;
}

const skipped = ['placeholderTextColor', 'editable', 'scrollEnabled', 'keyboardShouldPersistTaps'];
const domProps = props => Object.fromEntries(Object.entries(props)
  .filter(([key]) => (!key.startsWith('accessibility') || key === 'accessibilityLabel') && !skipped.includes(key))
  .map(([key, value]) => key === 'accessibilityLabel' ? ['aria-label', value] : [key, value]));
const rn = {
  StyleSheet: { create: styles => styles },
  ScrollView: ({ children }) => React.createElement('main', null, children),
  Pressable: ({ children, style, ...props }) => React.createElement('div', {
    ...domProps(props), style: typeof style === 'function' ? style({ pressed: false }) : style,
  }, typeof children === 'function' ? children({ pressed: false }) : children),
  TextInput: props => React.createElement('input', domProps(props)),
  Text: ({ children, ...props }) => React.createElement('span', domProps(props), children),
  View: ({ children, ...props }) => React.createElement('div', domProps(props), children),
};

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');

function reset() {
  selectedGateway = null;
  selectedDevice = null;
  branchId = 'shop-a';
  loadingBranches = false;
  branchError = '';
  listState = {};
  mutations = [];
  reloads = 0;
  mutateAction = async (operation, payload) => { mutations.push([operation, payload]); return { id: 'ok', name: 'Nombre guardado' }; };
}

function harness(name) {
  const values = [], destinations = [];
  let cursor = 0;
  hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], next => { values[index] = typeof next === 'function' ? next(values[index]) : next; }];
    },
  };
  let Screen;
  try { Screen = load(name); } finally { hooks = null; }
  function render() {
    cursor = 0;
    return React.createElement(Screen, { go: route => destinations.push(route) });
  }
  function find(predicate) {
    let found;
    function visit(node) {
      if (!React.isValidElement(node) || found) return;
      if (predicate(node)) { found = node; return; }
      let current = node;
      if (typeof current.type === 'function') {
        try { current = current.type(current.props); } catch { return; }
        if (!React.isValidElement(current)) return;
        visit(current);
        return;
      }
      React.Children.forEach(current.props.children ?? null, visit);
    }
    visit(render());
    return found;
  }
  function labelled(label) {
    const found = find(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function');
    assert.ok(found, `Falta la acción ${label}`);
    return found;
  }
  function button(label) {
    const found = find(node => node.props.children === label && typeof node.props.onPress === 'function');
    assert.ok(found, `Falta el botón ${label}`);
    return found;
  }
  function styleHas(color) {
    return Boolean(find(node => {
      const value = node.props.style;
      const styles = Array.isArray(value) ? value : [value];
      return styles.some(style => style && typeof style === 'object' && Object.values(style).includes(color));
    }));
  }
  return { render, find, labelled, button, destinations, styleHas };
}

test('R8 conserva las rutas de equipos y el acceso desde Tienda e Inicio', () => {
  const navigator = source('../src/app/AppNavigator.js');
  assert.ok(navigator.includes('devices: Devices'));
  assert.ok(navigator.includes("'registered-devices': RegisteredDevices"));
  const panel = source('../src/screens/PanelScreen.js');
  assert.ok(panel.includes("go('devices')"));
  const home = source('../src/screens/home/HomeScreen.js');
  assert.ok(home.includes("go('devices')"), 'El atajo Equipos sigue en Inicio');
});

test('la lista de gateways usa nombres reales, estado visible y acciones existentes', () => {
  reset();
  const h = harness('DevicesScreen');
  const markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Equipos'));
  assert.ok(markup.includes('Volver a Tienda'));
  assert.ok(markup.includes('Cambiar tienda'));
  assert.ok(markup.includes('Inicio · Tienda · Alertas · Cuenta'));
  assert.ok(markup.includes('Equipo principal Centro'));
  assert.ok(markup.includes('Conectado'));
  assert.ok(markup.includes('Ver todos los equipos'));
  assert.ok(markup.includes('Actualizar'));
  assert.ok(markup.includes('Agregar equipo'));
  assert.ok(!markup.includes('Gateway'));
  assert.ok(!markup.includes('nodos'));

  h.labelled('Ver Equipo principal Centro').props.onPress();
  assert.deepEqual(h.destinations, ['registered-devices']);
  assert.equal(selectedGateway.id, 'gw1');

  h.button('Ver todos los equipos').props.onPress();
  assert.deepEqual(h.destinations, ['registered-devices', 'registered-devices']);
  assert.equal(selectedGateway, null, 'La vista de todos los equipos sigue disponible');
});

test('la lista de gateways distingue carga, error y ausencia de sucursal', () => {
  reset();
  loadingBranches = true;
  assert.ok(renderToStaticMarkup(harness('DevicesScreen').render()).includes('Cargando tiendas'));

  reset();
  branchError = 'Error HTTP 500';
  let h = harness('DevicesScreen');
  let markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('No pudimos cargar tus tiendas'));
  assert.ok(h.styleHas('#F8EAEA'), 'Los errores usan rojo apagado');
  assert.ok(!markup.includes('Error HTTP 500'));
  h.button('Reintentar').props.onPress();
  assert.equal(reloads, 1);

  reset();
  branchId = '';
  markup = renderToStaticMarkup(harness('DevicesScreen').render());
  assert.ok(markup.includes('Sin tienda seleccionada'));
  assert.ok(!markup.includes('Agregar equipo'));
});

test('los equipos muestran nombres reconocibles, estado textual y los cuatro filtros', () => {
  reset();
  const h = harness('RegisteredDevicesScreen');
  const markup = renderToStaticMarkup(h.render());
  for (const label of ['Todos', 'Cámaras', 'Aforo y ambiente', 'Guía con luz']) assert.ok(markup.includes(label), label);
  assert.ok(markup.includes('Cámara pasillo 2'));
  assert.ok(markup.includes('Caja'));
  assert.ok(markup.includes('Sin conexión'));
  assert.ok(markup.includes('Conectado'));
  assert.ok(markup.includes('Sin información de conexión'));
  assert.ok(markup.includes('data-cloud-off="true"'), 'Sin conexión lleva el icono de nube tachada');
  assert.ok(h.styleHas('#FDF3D9'), 'Sin conexión usa el ámbar suave, no el rojo de error');
  assert.ok(!h.styleHas('#F8EAEA'), 'Un aviso de conexión no se pinta como error');
  assert.ok(!markup.includes('NODO-A1'), 'El código técnico no sustituye al nombre');
  assert.ok(markup.includes('6 equipos'));
  assert.ok(markup.includes('Página 1 de 2'));
  assert.ok(markup.includes('Agregar equipo'));
});

test('los filtros conservan la paginación y abren el detalle correcto', () => {
  reset();
  const h = harness('RegisteredDevicesScreen');
  h.labelled('Cámaras').props.onPress();
  let markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Cámara caja'));
  assert.ok(!markup.includes('Guía pasillo 1'));
  assert.ok(markup.includes('2 equipos'));
  assert.ok(!markup.includes('Página 1 de 2'));

  h.labelled('Guía con luz').props.onPress();
  markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Guía pasillo 1'));
  assert.ok(markup.includes('Guía pasillo 3'));
  assert.ok(!markup.includes('Cámara caja'));

  h.labelled('Ver Guía pasillo 1').props.onPress();
  assert.deepEqual(h.destinations, ['guide']);
  assert.equal(selectedDevice.id, 'd5');
});

test('la paginación de equipos muestra cinco por página y respeta los extremos', () => {
  reset();
  const h = harness('RegisteredDevicesScreen');
  assert.equal(h.labelled('Página anterior').props.disabled, true);
  h.labelled('Página siguiente').props.onPress();
  const markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Página 2 de 2'));
  assert.ok(markup.includes('Guía pasillo 3'));
  assert.ok(!markup.includes('Cámara pasillo 2'));
  assert.equal(h.labelled('Página siguiente').props.disabled, true);
});

test('el equipo principal conserva nombre y actualización de Wi-Fi con lenguaje claro', async () => {
  reset();
  selectedGateway = gateways[0];
  const h = harness('RegisteredDevicesScreen');
  let markup = renderToStaticMarkup(h.render());
  assert.ok(markup.includes('Equipo principal Centro'));
  assert.ok(markup.includes('Nombre del equipo principal'));
  assert.ok(markup.includes('Actualizar Wi-Fi de equipos'));
  assert.ok(!markup.includes('Raspberry'));
  assert.equal(h.button('Guardar nombre').props.disabled, true, 'Sin cambio no se guarda');

  h.find(node => node.props.accessibilityLabel === 'Nombre del equipo principal').props.onChangeText('Equipo principal Tienda');
  h.button('Guardar nombre').props.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(mutations, [['updateGateway', { gatewayId: 'gw1', name: 'Equipo principal Tienda' }]]);

  h.button('Actualizar Wi-Fi de equipos').props.onPress();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(mutations.at(-1)[0], 'updateDeviceWifi');
  assert.ok(renderToStaticMarkup(h.render()).includes('El equipo principal abrió la actualización'));
});
