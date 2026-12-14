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
const codeCache = new Map();
const rn = {
  StyleSheet: { create: value => value },
  View: ({ children }) => React.createElement('div', null, children),
  ScrollView: ({ children }) => React.createElement('main', null, children),
  Text: ({ children }) => React.createElement('span', null, children),
  TextInput: ({ value, accessibilityLabel }) => React.createElement('input', { value, readOnly: true, 'aria-label': accessibilityLabel }),
  Pressable: ({ children, disabled, accessibilityLabel }) => React.createElement('button', { disabled, 'aria-label': accessibilityLabel }, children),
  ActivityIndicator: () => null,
};
function harness(name, options = {}) {
  const calls = [], routes = [], alerts = [], values = [], modules = new Map();
  let cursor = 0, reloads = 0, result;
  const context = {
    branchId: 'branch', device: { id: 'guide1', type: 'guide', name: 'Guía bebidas', location: 'Pasillo' },
    draft: { id: 'l1', channel: 0, name: 'Luz agua', shelfId: 's1', mode: 'edit' },
    setDraft: value => { context.draft = value; },
    selectDevice: value => { context.device = value; },
    setResult: value => { result = value; },
    mutate: async (op, payload) => {
      calls.push([op, payload]);
      if (op === 'testLight') return { status: 'applied', light: 'on' };
      if (op === 'assignGuideProduct') return { productId: payload.productId };
      return { ...payload, id: payload.lightId || payload.deviceId || 'lnew' };
    }, ...options.context,
  };
  const data = {
    getGuide: { id: 'guide1', online: false, lights: [{ id: 'l1', channel: 0, name: 'Luz agua', shelfId: 's1', shelfName: 'Bebidas' }] },
    listLightChannels: [{ id: 0, available: false, declared: true }, { id: 1, available: true, declared: true }],
    listGuideAssociations: [{ productId: 'p1', productName: 'Agua', guidePointId: 'l1', shelfId: 's1', shelfName: 'Bebidas', channel: 0, nodeId: 'guide1' }],
    listShelves: [{ id: 's1', name: 'Bebidas' }, { id: 's2', name: 'Panadería' }],
    listShelfGuideProducts: [],
    listProducts: [{ id: 'p2', name: 'Pan' }],
    listShelfProductAssignments: [{ productId: 'p2', shelfId: 's1' }],
    ...options.data,
  };
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial;
      return [values[i], next => { values[i] = typeof next === 'function' ? next(values[i]) : next; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in values)) values[i] = { current: initial };
      return values[i];
    },
    useEffect: () => {},
  };
  function load(relative) {
    if (modules.has(relative)) return modules.get(relative).exports;
    const filename = fileURLToPath(new URL(`../src/${relative}.js`, import.meta.url));
    const mod = new Module(filename);
    modules.set(relative, mod); mod.filename = filename;
    mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return { ...rn, Alert: { alert: (...args) => alerts.push(args) } };
      if (id === './DeviceUI') return {
        useDevices: () => context,
        useData: operation => ({ loading: false, error: '', data: data[operation], reload: () => { reloads++; }, ...options.states?.[operation] }),
        deviceLabel: value => value?.name || 'Guía LED',
        statusLabel: value => value?.online === false ? 'Sin conexión' : value?.online === true ? 'Conectado' : 'Sin información de conexión',
      };
      if (id.endsWith('/AuthContext')) return { useAuth: () => ({ accessToken: 'test' }) };
      if (id.endsWith('/guideService')) return {
        newIdempotencyKey: () => 'key',
        createGuideRequest: async payload => { calls.push(['ON', payload]); return options.onResponse || { id: 'session', status: 'active', light: 'on' }; },
        cancelGuideRequest: async payload => { calls.push(['OFF', payload]); return options.offResponse || { id: 'session', status: 'cancelled', light: 'off' }; },
        getGuideRequest: async () => options.onResponse,
      };
      if (id.endsWith('/deviceService')) return { validLight: value => !!value.name?.trim() && !!value.shelfId && value.channel != null };
      if (id.endsWith('/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
      if (id.endsWith('/layout')) return { BottomNav: () => React.createElement('nav', null, 'Inicio · Tienda · Alertas · Cuenta') };
      if (id.endsWith('/account')) return { AccountIcon: () => null };
      if (/\/(DetailsIcon|CloudOffIcon|ArrowUpRight|BranchSwitcher)$/.test(id)) return { __esModule: true, default: () => null };
      if (id.startsWith('../../theme/')) return load(`theme/${id.split('/').at(-1)}`);
      if (id === './home') return load('theme/home');
      if (id.startsWith('./')) return load(`screens/devices/${id.slice(2)}`);
      return require(id);
    };
    if (!codeCache.has(filename)) codeCache.set(filename, transformSync(readFileSync(filename, 'utf8'), {
      filename, configFile: false, babelrc: false, plugins: [
        [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
        expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
      ],
    }).code);
    mod._compile(codeCache.get(filename), filename);
    return mod.exports;
  }
  const exports = load(name.includes('/') ? name : `screens/devices/${name}`);
  const Screen = options.exportName ? exports[options.exportName] : exports.default;
  function render() { cursor = 0; return Screen({ go: (...args) => routes.push(args), ...options.props }); }
  function find(predicate) {
    function visit(node) {
      if (Array.isArray(node)) {
        for (const child of node) { const found = visit(child); if (found) return found; }
        return null;
      }
      if (!React.isValidElement(node)) return null;
      if (predicate(node)) return node;
      if (typeof node.type === 'function') return visit(node.type(node.props));
      for (const child of React.Children.toArray(node.props.children)) {
        const found = visit(child); if (found) return found;
      }
      return null;
    }
    return visit(render());
  }
  return {
    context, data, calls, routes, alerts, find,
    result: () => result, reloads: () => reloads,
    html: () => renderToStaticMarkup(render()),
    action(label) {
      const node = find(node => node.props.onPress && (node.props.accessibilityLabel === label ||
        React.Children.toArray(node.props.children).filter(child => typeof child === 'string' || typeof child === 'number').join('') === label));
      assert.ok(node, `Falta ${label}`); return node;
    },
    field(label) {
      const node = find(node => node.props.onChangeText && (node.props.label === label || node.props.accessibilityLabel === label));
      assert.ok(node, `Falta ${label}`); return node;
    },
  };
}

test('editar luz lleva a su estante para reasignar y no cambia el estante desde el formulario de nombre', () => {
  const h = harness('EditLightScreen');
  assert.doesNotMatch(h.html(), /Panadería/);
  h.action('Cambiar estante en Estantes').props.onPress();
  assert.deepEqual(h.routes.at(-1), ['shelves', { shelfId: 's1' }]);
  assert.equal(h.calls.length, 0);
});

test('guía: filas compactas, desconexión ámbar y expansión de un solo canal', () => {
  const h = harness('GuideNodeScreen');
  assert.match(h.html(), /Agua|LED 2/);
  assert.doesNotMatch(h.html(), /Cada número corresponde|ESP32|Editar nodo|Configurar LED 2/);
  assert.ok(h.find(node => Array.isArray(node.props.style) && node.props.style.some(style => style?.backgroundColor === '#FDF3D9')));
  h.action('Ver LED 2').props.onPress();
  assert.equal(h.action('Ver LED 2').props.accessibilityState.expanded, true);
  h.action('Configurar LED 2').props.onPress();
  assert.equal(h.context.draft.channel, 1);
  assert.equal(h.routes.at(-1)[0], 'add-light');
  h.action('Ver LED 1').props.onPress();
  assert.equal(h.action('Ver LED 2').props.accessibilityState.expanded, false);
  h.action('Cambiar producto en la repisa').props.onPress();
  assert.deepEqual(h.routes.at(-1), ['shelves', { shelfId: 's1' }]);
});

test('guía: capacidad prevista no se presenta como capacidad confirmada y error no habilita control', () => {
  let h = harness('GuideNodeScreen', { data: { listLightChannels: [{ id: 0, available: true, declared: false }] } });
  assert.match(h.html(), /canales previstos|aún no confirmó/);
  h = harness('GuideNodeScreen', { states: { listGuideAssociations: { error: 'HTTP 500' } } });
  assert.match(h.html(), /No pudimos cargar/);
  assert.equal(h.action('Control de LED · ON / OFF').props.disabled, true);
  assert.doesNotMatch(h.html(), /HTTP 500|0 con producto/);
});

test('guía: nombre y ubicación guardan inline, sin ruta extra, y protegen cambios al salir', async () => {
  const h = harness('GuideNodeScreen');
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  h.field('Nombre').props.onChangeText('Guía principal');
  h.action('Volver a Equipos').props.onPress();
  assert.equal(h.routes.length, 0);
  assert.equal(h.alerts.at(-1)[0], '¿Salir sin guardar?');
  await h.action('Guardar cambios').props.onPress();
  assert.match(h.html(), /Cambios guardados/);
  assert.equal(h.context.device.name, 'Guía principal');
  assert.equal(h.routes.length, 0);
  assert.equal(h.action('Guardar cambios').props.disabled, true);
});

test('editar luz: canal fijo, cambios en contexto y prueba sin pantalla intermedia', async () => {
  const h = harness('EditLightScreen');
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  h.field('Nombre de la luz').props.onChangeText('Agua entrada');
  await h.action('Probar luz · 5 s').props.onPress();
  assert.match(h.html(), /Luz activada/);
  await h.action('Guardar cambios').props.onPress();
  assert.equal(h.calls.find(([op]) => op === 'updateLight')[1].channel, 0);
  assert.match(h.html(), /Cambios guardados/);
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  assert.equal(h.routes.length, 0);
});

test('editar luz: no se permite cambiar el canal físico ni confirmar respuestas incompletas', async () => {
  let h = harness('EditLightScreen');
  h.context.draft.channel = 4;
  h.field('Nombre de la luz').props.onChangeText('Cambio');
  assert.equal(h.action('Guardar cambios').props.disabled, true);
  h = harness('EditLightScreen', { context: { mutate: async () => ({ id: 'otro' }) } });
  h.field('Nombre de la luz').props.onChangeText('Cambio');
  await h.action('Guardar cambios').props.onPress();
  assert.doesNotMatch(h.html(), /Cambios guardados/);
  assert.match(h.html(), /No se pudo confirmar/);
});

test('probar luz: ACK desconocido/rechazado o error nunca indica activación', async () => {
  for (const response of [{ status: 'unknown', light: 'on' }, { status: 'rejected', light: 'off' }]) {
    const h = harness('screens/devices/GuideUI', { exportName: 'LightTest', props: { channel: 0 }, context: { mutate: async () => response } });
    await h.action('Probar luz · 5 s').props.onPress();
    assert.doesNotMatch(h.html(), /Luz activada/);
    assert.match(h.html(), /Estado desconocido|ocupada/);
  }
});

test('configurar luz: reintento parcial no crea otro canal y doble toque no duplica solicitudes', async () => {
  let fail = true, resolve;
  const pending = new Promise(done => { resolve = done; });
  const h = harness('AddLightScreen', { context: {
    draft: { name: 'Luz 2', channel: 1, shelfId: 's1', mode: 'add' },
    mutate: async (op, payload) => {
      h.calls.push([op, payload]);
      if (op === 'addLight') { await pending; h.data.getGuide.lights.push({ id: 'l2', channel: 1 }); return { ...payload, id: 'l2' }; }
      if (fail) throw new Error('offline');
      return { productId: payload.productId };
    },
  } });
  h.action('Elegir otro producto del catálogo').props.onPress();
  h.action('Pan').props.onPress();
  const click = h.action('Guardar LED y asociar producto').props.onPress;
  const first = click(); await click();
  assert.equal(h.calls.length, 1);
  resolve(); await first;
  assert.equal(h.context.draft.id, 'l2');
  assert.match(h.html(), /no se confirmó la asociación/);
  fail = false;
  await h.action('Guardar LED y asociar producto').props.onPress();
  assert.equal(h.calls.filter(([op]) => op === 'addLight').length, 1);
  assert.equal(h.routes.at(-1)[0], 'guide');
});

test('control: no inventa cuenta regresiva y OFF conserva su propia sesión sin fingir apagado', async () => {
  const h = harness('TestProductLightScreen', { offResponse: { id: 'session', status: 'active', light: 'unknown', closing: true } });
  assert.match(h.html(), /Sin consultar/);
  assert.doesNotMatch(h.html(), /60 s|ROI|SKU:/);
  await h.action('ON · Encender LED 1').props.onPress();
  assert.match(h.html(), /Encendido/);
  assert.doesNotMatch(h.html(), /60 s/);
  await h.action('OFF · Apagar LED 1').props.onPress();
  assert.equal(h.calls.at(-1)[1].requestId, 'session');
  assert.match(h.html(), /Apagando/);
  assert.doesNotMatch(h.html(), /Estado: Apagado/);
  assert.equal(h.action('ON · Encender LED 1').props.disabled, true);
});

test('guía: eliminación confirmada y retiro forzado conservan sus comprobaciones', async () => {
  let force = false;
  const h = harness('DeleteDeviceScreen', { context: { mutate: async (op, payload) => {
    h.calls.push([op, payload]);
    if (!payload.force) throw new Error('offline');
    force = payload.force; return { id: 'guide1', deleted: true };
  } } });
  h.action('Conservar guía').props.onPress();
  assert.equal(h.routes.at(-1)[0], 'guide');
  await h.action('Eliminar guía').props.onPress();
  assert.equal(force, false);
  h.action('El equipo está ausente').props.onPress();
  assert.match(h.html(), /conservará su identidad/);
  await h.action('Confirmar retiro del registro').props.onPress();
  assert.equal(force, true);
  assert.equal(h.context.device, null);
  assert.equal(h.routes.at(-1)[0], 'registered-devices');
});

test('guía: fallo al editar datos no inventa éxito y preserva texto para reintentar', async () => {
  const h = harness('GuideNodeScreen', { context: { mutate: async () => { throw new Error('HTTP 500 internal'); } } });
  h.field('Nombre').props.onChangeText('Guía principal');
  await h.action('Guardar cambios').props.onPress();
  assert.equal(h.field('Nombre').props.value, 'Guía principal');
  assert.match(h.html(), /No pudimos confirmar/);
  assert.doesNotMatch(h.html(), /HTTP 500|Cambios guardados/);
  assert.equal(h.action('Guardar cambios').props.disabled, false);
});

test('control: búsqueda y filtro por guía no ofrecen otras asociaciones ni falsos resultados', () => {
  const h = harness('TestProductLightScreen', { context: { draft: { controlNodeId: 'guide1', controlBack: 'guide' } }, data: {
    listGuideAssociations: [
      { productId: 'p1', productName: 'Agua', channel: 0, shelfName: 'Bebidas', nodeId: 'guide1' },
      { productId: 'p2', productName: 'Pan', channel: 1, shelfName: 'Panadería', nodeId: 'guide2' },
    ],
  } });
  assert.match(h.html(), /Agua/);
  assert.doesNotMatch(h.html(), /Panadería/);
  h.field('Buscar producto o estante').props.onChangeText('No coincide');
  assert.match(h.html(), /Sin resultados/);
  assert.doesNotMatch(h.html(), /Estado: Apagado/);
});
