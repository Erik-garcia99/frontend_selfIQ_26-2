import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { deviceDate, deviceReading } from '../src/utils/deviceDetail.js';
import { parseAforoCount } from '../src/utils/aforoAdjustment.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
let state, selected, destinations, hooks, context, alerts, mutations, result;
const rn = {
  StyleSheet: { create: value => value },
  Text: ({ children }) => React.createElement('span', null, children),
  View: ({ children }) => React.createElement('div', null, children),
  ScrollView: ({ children }) => React.createElement('main', null, children),
  ActivityIndicator: () => null,
  Alert: { alert: (...args) => alerts.push(args) },
  Pressable: ({ children, onPress, accessibilityLabel }) => React.createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel }, children),
};
function load(relative) {
  const filename = fileURLToPath(new URL(`../src/${relative}.js`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return { ...React, useState: (...args) => hooks.useState(...args),
      useRef: (...args) => hooks.useRef(...args), useEffect: (...args) => hooks.useEffect(...args) };
    if (id === 'react-native') return rn;
    if (id === './DeviceUI') return {
      useDevices: () => context,
      useData: () => state,
      deviceLabel: device => device.name,
      statusLabel: device => device.online === true ? 'Conectado' : device.online === false ? 'Sin conexión' : 'Sin información de conexión',
    };
    if (id === './DevicesUI') return {
      DevicesAction: ({ children, onPress, disabled, loading }) => React.createElement('button', { onClick: onPress, disabled: disabled || loading }, children),
      DevicesNotice: ({ title, children }) => React.createElement('section', null, title, children),
      DevicesSection: ({ title, children }) => React.createElement('section', null, title, children),
      DeviceField: ({ label, value }) => React.createElement('input', { 'aria-label': label, value, readOnly: true }),
    };
    if (id.endsWith('/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
    if (id.endsWith('/layout')) return { BottomNav: () => React.createElement('nav', null, 'Tienda') };
    if (id.endsWith('/account')) return { AccountIcon: () => null };
    if (id.endsWith('/BatteryState')) return { __esModule: true, default: () => null };
    if (id.endsWith('/AuthContext')) return { useAuth: () => ({ accessToken: 'token', user: context.user }) };
    if (id.endsWith('/useBattery')) return { useBattery: () => ({ data: null, loading: false, error: '', refresh: () => {} }) };
    if (/\/(CloudOffIcon|NoReading)$/.test(id)) return { __esModule: true, default: () => null };
    if (id.startsWith('../../theme/')) return load(`theme/${id.split('/').at(-1)}`);
    if (id === './home') return load('theme/home');
    if (id.endsWith('/deviceDetail')) return { deviceDate, deviceReading };
    if (id.endsWith('/aforoAdjustment')) return { parseAforoCount };
    return require(id);
  };
  const code = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  }).code;
  mod._compile(code, filename);
  return mod.exports;
}
const Screen = load('screens/devices/AforoDetailScreen').default;
function harness(next, options = {}) {
  selected = null;
  destinations = [];
  alerts = []; mutations = []; result = null;
  context = {
    branchId: 'b1', device: { id: 'd1', name: 'Entrada' },
    selectDevice: value => { selected = value; },
    setResult: value => { result = value; },
    mutate: async (operation, payload) => { mutations.push([operation, payload]); return { id: payload.deviceId, name: payload.name, location: payload.location }; },
    ...options.context,
  };
  let values = [], cursor = 0;
  const cleanups = [];
  hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = initial;
      return [values[i], value => { values[i] = typeof value === 'function' ? value(values[i]) : value; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = { current: initial };
      return values[i];
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!(i in values)) {
        values[i] = deps;
        cleanups.push(callback());
      }
    },
  };
  state = { loading: false, error: '', reload: () => destinations.push('reload'), ...next };
  function element() {
    cursor = 0;
    const wrapper = Screen({ go: route => destinations.push(route) });
    return wrapper.type(wrapper.props);
  }
  function find(predicate) {
    function visit(node) {
      if (!React.isValidElement(node)) return null;
      if (predicate(node)) return node;
      if (typeof node.type === 'function') return visit(node.type(node.props));
      for (const child of React.Children.toArray(node.props.children)) {
        const match = visit(child);
        if (match) return match;
      }
      return null;
    }
    return visit(element());
  }
  return {
    element, find,
    unmount: () => cleanups.forEach(cleanup => cleanup?.()),
    html: () => renderToStaticMarkup(element()),
    action: label => {
      const node = find(node => node.props.onPress && (node.props.children === label || node.props.accessibilityLabel === label));
      assert.ok(node, `Falta ${label}`); return node;
    },
    field: label => {
      const node = find(node => node.props.label === label && node.props.onChangeText);
      assert.ok(node, `Falta campo ${label}`); return node;
    },
  };
}
function render(next) {
  const h = harness(next);
  return { element: h.element(), html: h.html() };
}
function press(node, label) {
  if (!React.isValidElement(node)) return false;
  if (node.props.onPress && (node.props.children === label || node.props.accessibilityLabel === label)) {
    node.props.onPress();
    return true;
  }
  if (typeof node.type === 'function') return press(node.type(node.props), label);
  return React.Children.toArray(node.props.children).some(child => press(child, label));
}

test('R9 muestra solo números reales, incluido cero; no rellena lecturas', () => {
  assert.equal(deviceReading(0, 'personas'), '0 personas');
  for (const value of [null, undefined, '', '20', NaN, Infinity]) assert.equal(deviceReading(value, '°C'), null);
  assert.equal(deviceReading(21.5, '°C'), '21.5 °C');
  assert.equal(deviceDate('incorrecta'), null);
  assert.equal(deviceDate(null), null);
  assert.ok(deviceDate('2026-12-03T12:00:00Z'));
});

test('R9 conserva lecturas históricas con fecha, conexión y datos reales', () => {
  const { html } = render({ data: { id: 'd1', name: 'Entrada', online: false, location: 'Acceso', readings: { occupancy: 0, temperature: 22, humidity: 40, measuredAt: '2026-12-03T12:00:00Z' } } });
  for (const text of ['Sin conexión', '0 personas', '22 °C', '40 %', 'Acceso', 'Medición:', 'no indican por sí solas el estado actual']) assert.ok(html.includes(text), text);
});

test('R9 diferencia carga, error con reintento, selección vacía y falta de lecturas', () => {
  assert.match(render({ loading: true }).html, /Cargando equipo/);
  const error = render({ error: 'HTTP 500 interno' });
  assert.match(error.html, /No pudimos cargar el equipo/);
  assert.doesNotMatch(error.html, /HTTP 500|Editar datos/);
  assert.ok(press(error.element, 'Reintentar'));
  assert.deepEqual(destinations, ['reload']);
  assert.match(render({}).html, /No hay un equipo seleccionado/);
  const { html } = render({ data: { id: 'd1', name: 'Entrada' } });
  assert.match(html, /Sin información de conexión/);
  assert.match(html, /Sin fecha de medición/);
  assert.equal((html.match(/Sin lectura/g) || []).length, 3);
  assert.doesNotMatch(html, /Invalid Date|undefined|null/);
});

test('R9 conserva vuelta a la lista y confirmación de eliminación sin pantalla de edición', () => {
  const device = { id: 'd1', name: 'Entrada' };
  const { element } = render({ data: device });
  for (const [label, route] of [['Volver a Equipos', 'registered-devices'], ['Eliminar equipo', 'delete-device']]) {
    assert.ok(press(element, label));
    assert.equal(destinations.at(-1), route);
  }
  assert.equal(selected, device);
  assert.doesNotMatch(renderToStaticMarkup(element), /Editar datos/);
});

test('aforo y ambiente: los mismos datos son editables y Guardar solo se habilita ante un cambio válido', () => {
  const h = harness({ data: { id: 'd1', name: 'Entrada', location: 'Acceso' } });
  assert.equal(h.field('Nombre').props.value, 'Entrada');
  assert.equal(h.field('Ubicación').props.value, 'Acceso');
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  h.field('Nombre').props.onChangeText('Entrada principal');
  assert.equal(h.action('Guardar cambios').props.disabled, false);
  h.field('Nombre').props.onChangeText(' Entrada ');
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  h.field('Ubicación').props.onChangeText('   ');
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  h.field('Ubicación').props.onChangeText('Puerta norte');
  assert.equal(h.action('Guardar cambios').props.disabled, false);
});

test('aforo y ambiente: guardar confirma en contexto, actualiza datos y conserva lecturas y conexión', async () => {
  const readings = { occupancy: 0, temperature: 23, humidity: 40, measuredAt: '2026-12-03T12:00:00Z' };
  const h = harness({ data: { id: 'd1', name: 'Entrada', location: 'Acceso', online: false, readings } });
  h.field('Nombre').props.onChangeText(' Entrada principal ');
  await h.action('Guardar cambios').props.onPress();
  assert.deepEqual(mutations, [['updateDevice', { deviceId: 'd1', name: 'Entrada principal', location: 'Acceso' }]]);
  assert.equal(destinations.length, 0);
  assert.equal(selected.name, 'Entrada principal');
  assert.equal(result, selected);
  assert.equal(selected.readings, readings);
  assert.equal(selected.online, false);
  assert.match(h.html(), /Cambios guardados/);
  assert.match(h.html(), /0 personas|23 °C/);
  assert.equal(h.field('Nombre').props.value, 'Entrada principal');
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  h.field('Ubicación').props.onChangeText('Puerta norte');
  assert.doesNotMatch(h.html(), /Cambios guardados/);
  assert.equal(h.action('Guardar cambios').props.disabled, false);
});

test('aforo y ambiente: no duplica guardados, bloquea campos y navegación mientras espera', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const h = harness({ data: { id: 'd1', name: 'Entrada', location: 'Acceso' } }, {
    context: { mutate: async (operation, payload) => { mutations.push([operation, payload]); return pending; } },
  });
  h.field('Nombre').props.onChangeText('Entrada norte');
  const click = h.action('Guardar cambios').props.onPress;
  const first = click(); await click();
  assert.equal(mutations.length, 1);
  assert.equal(h.field('Nombre').props.editable, false);
  assert.equal(h.action('Volver a Equipos').props.disabled, true);
  assert.equal(h.action('Eliminar equipo').props.disabled, true);
  h.action('Volver a Equipos').props.onPress();
  assert.equal(destinations.length, 0);
  resolve({ id: 'd1', name: 'Entrada norte', location: 'Acceso' }); await first;
  assert.equal(h.field('Nombre').props.editable, true);
});

test('aforo y ambiente: error o respuesta sin confirmar conserva el borrador sin inventar éxito', async () => {
  for (const mutate of [async () => { throw new Error('HTTP 500 interno'); }, async () => ({}), async () => ({ id: 'otro', name: 'Incorrecto', location: 'Otro' })]) {
    const h = harness({ data: { id: 'd1', name: 'Entrada', location: 'Acceso' } }, { context: { mutate } });
    h.field('Nombre').props.onChangeText('Entrada norte');
    await h.action('Guardar cambios').props.onPress();
    assert.equal(h.field('Nombre').props.value, 'Entrada norte');
    assert.equal(h.action('Guardar cambios').props.disabled, false);
    assert.match(h.html(), /No pudimos confirmar los cambios/);
    assert.doesNotMatch(h.html(), /Cambios guardados|HTTP 500/);
    assert.equal(selected, null);
  }
});

test('aforo: valida cantidad real y pide confirmación sin enviar al escribir', async () => {
  const h = harness({ data: { id: 'd1', type: 'occupancy', name: 'Radar', location: 'Puerta' } },
    { context: { user: { role: 'manager' } } });
  for (const value of ['', '-1', '1.5', '101', 'abc']) {
    h.field('Personas reales').props.onChangeText(value);
    h.action('Ajustar aforo').props.onPress();
    assert.match(h.html(), /cantidad entera de 0 a 100/);
    assert.equal(alerts.length, 0);
  }
  h.field('Personas reales').props.onChangeText('1');
  h.action('Ajustar aforo').props.onPress();
  assert.equal(alerts.length, 1);
  assert.equal(mutations.length, 0);
  assert.match(alerts[0][1], /entradas y salidas acumuladas se conservarán/);
  alerts[0][2][0].onPress();
  assert.equal(h.field('Personas reales').props.editable, true);
});

test('aforo: éxito solo tras respuesta del nodo; no cambia la lectura de forma optimista', async () => {
  let resolve, refreshes = 0;
  const pending = new Promise(done => { resolve = done; });
  const h = harness({ data: { id: 'd1', type: 'occupancy', name: 'Radar', location: 'Puerta',
    readings: { occupancy: 3 } }, refresh: () => { refreshes++; } }, {
    context: { user: { role: 'owner' }, mutate: async (operation, payload) => {
      mutations.push([operation, payload]); return pending;
    } },
  });
  h.field('Personas reales').props.onChangeText('1');
  const click = h.action('Ajustar aforo').props.onPress;
  click(); click();
  assert.equal(alerts.length, 1);
  const applying = alerts[0][2][1].onPress();
  assert.equal(mutations.length, 1);
  assert.match(h.html(), /3 personas/);
  assert.doesNotMatch(h.html(), /confirmó el ajuste/);
  h.action('Volver a Equipos').props.onPress();
  assert.equal(destinations.length, 0);
  resolve({ applied: true, node_id: 'd1', occupancy: 1 });
  await applying;
  assert.match(h.html(), /confirmó el ajuste a 1 personas/);
  assert.equal(refreshes, 1);
  assert.match(h.html(), /3 personas/);
  state.data = { ...state.data, readings: { occupancy: 1, temperature: 23, humidity: 40 } };
  assert.match(h.html(), /1 personas/);
});

test('aforo: timeout no muestra éxito y desmontar ignora confirmaciones tardías', async () => {
  const h = harness({ data: { id: 'd1', type: 'occupancy', name: 'Radar', location: 'Puerta' } },
    { context: { user: { role: 'manager' }, mutate: async () => { throw new Error('timeout'); } } });
  h.field('Personas reales').props.onChangeText('0');
  h.action('Ajustar aforo').props.onPress();
  await alerts[0][2][1].onPress();
  assert.match(h.html(), /Consulta las lecturas antes de repetir/);
  assert.doesNotMatch(h.html(), /confirmó el ajuste a/);
  let resolve;
  const second = harness({ data: { id: 'd1', type: 'occupancy', name: 'Radar', location: 'Puerta' } },
    { context: { user: { role: 'manager' }, mutate: () => new Promise(done => { resolve = done; }) } });
  second.field('Personas reales').props.onChangeText('1');
  second.action('Ajustar aforo').props.onPress();
  const task = alerts[0][2][1].onPress();
  second.unmount();
  resolve({ applied: true, node_id: 'd1', occupancy: 1 });
  await task;
  assert.doesNotMatch(second.html(), /confirmó el ajuste a/);
});

test('aforo: las nuevas lecturas llegan también después de editar metadatos', async () => {
  const h = harness({ data: { id: 'd1', name: 'Entrada', location: 'Puerta', readings: { occupancy: 3 } } });
  h.field('Nombre').props.onChangeText('Entrada norte');
  await h.action('Guardar cambios').props.onPress();
  state.data = { ...state.data, readings: { occupancy: 1, temperature: 24, humidity: 50 } };
  assert.match(h.html(), /1 personas|24 °C|50 %/);
  assert.equal(h.field('Nombre').props.value, 'Entrada norte');
});

test('aforo y ambiente: volver con cambios permite seguir editando o descartarlos', () => {
  const h = harness({ data: { id: 'd1', name: 'Entrada', location: 'Acceso' } });
  h.field('Ubicación').props.onChangeText('Puerta norte');
  h.action('Volver a Equipos').props.onPress();
  assert.equal(destinations.length, 0);
  assert.equal(alerts[0][0], '¿Salir sin guardar?');
  assert.equal(alerts[0][2][0].style, 'cancel');
  assert.equal(h.field('Ubicación').props.value, 'Puerta norte');
  alerts[0][2][1].onPress();
  assert.deepEqual(destinations, ['registered-devices']);
});
