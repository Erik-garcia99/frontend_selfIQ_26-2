import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const wrap = ({ children }) => React.createElement('div', null, children);
const native = {
  View: wrap, ScrollView: wrap, KeyboardAvoidingView: wrap, Text: wrap,
  ActivityIndicator: () => null, Image: () => null, Switch: () => null,
  Platform: { OS: 'android' }, StyleSheet: { create: value => value, hairlineWidth: 1 },
  Pressable: ({ children, disabled, accessibilityLabel }) =>
    React.createElement('button', { disabled, 'aria-label': accessibilityLabel }, children),
  TextInput: ({ value, editable, accessibilityLabel }) =>
    React.createElement('input', { value, readOnly: editable === false, onChange: () => {}, 'aria-label': accessibilityLabel }),
};

function harness(type = 'occupancy', mutate = async () => ({ deleted: true })) {
  const cache = new Map(), values = [], destinations = [], mutations = [];
  let cursor = 0;
  const context = {
    device: { id: 'sensor-1', type, name: 'Control de aforo', macAddress: 'AA:BB:CC', location: 'Entrada' },
    mutate: async (operation, payload) => { mutations.push([operation, payload]); return mutate(operation, payload); },
    selectDevice: value => { context.device = value; }, setResult: () => {},
  };
  const hooks = { ...React, useState(initial) {
    const i = cursor++;
    if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial;
    return [values[i], next => { values[i] = typeof next === 'function' ? next(values[i]) : next; }];
  } };
  const CameraPage = wrap, GuidePage = ({ children }) => React.createElement('section', null, children);
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename); cache.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return hooks;
      if (id === 'react-native') return native;
      if (!id.startsWith('.')) return require(id);
      let path = resolve(dirname(filename), id);
      if (!extname(path)) path += '.js';
      if (path.endsWith('/context/DeviceContext.js')) return { useDevices: () => context };
      if (path.endsWith('/utils/useAlertBadge.js')) return { useAlertBadge: () => ({ count: 0, markSeen: () => {} }) };
      if (path.endsWith('/components/safeArea.js')) return { useSafeInsets: () => ({ top: 24, bottom: 20 }) };
      if (path.endsWith('/components/account.js')) return { AccountIcon: () => null };
      if (/\/(ArrowUpRight|StaffTabIcon|HeartIcon)\.js$/.test(path)) return { __esModule: true, default: () => null };
      if (path.endsWith('/services/deviceService.js')) return { deviceLabel: device => device.name };
      if (path.endsWith('/screens/devices/CameraUI.js')) return {
        CameraPage, CameraAction: wrap, CameraNotice: wrap, CameraError: () => null,
      };
      if (path.endsWith('/screens/devices/GuideUI.js')) return {
        Shell: GuidePage, Primary: wrap, Info: wrap, ErrorNotice: () => null,
      };
      if (/\.(png|jpg|jpeg)$/.test(path)) return {};
      return load(path);
    };
    mod._compile(transformSync(readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false,
      plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
        expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
    }).code, filename);
    return mod.exports;
  }
  const Screen = load(resolve(root, 'screens/devices/DeleteDeviceScreen.js')).default;
  const ui = load(resolve(root, 'components/layout.js'));
  const devices = load(resolve(root, 'screens/devices/DeviceUI.js'));
  const go = route => destinations.push(route);
  const tree = () => { cursor = 0; return Screen({ go }); };
  function find(node, predicate) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props.children)) {
      const found = find(child, predicate); if (found) return found;
    }
    return null;
  }
  return {
    tree, ui, devices, load, context, destinations, mutations, CameraPage, GuidePage,
    html: () => renderToStaticMarkup(tree()),
    action(label) {
      const node = find(tree(), node => node.props.children === label && node.props.onPress);
      assert.ok(node, label); return node.props;
    },
  };
}

test('eliminar aforo y ambiente usa el marco nuevo y conserva regresar a su ficha', () => {
  for (const type of ['occupancy', 'environment']) {
    const h = harness(type);
    assert.equal(h.tree().type, h.devices.Shell);
    assert.equal(h.tree().props.back, 'aforo-detail');
    assert.match(h.html(), /Eliminar equipo/);
    assert.match(h.html(), /AA:BB:CC/);
    assert.match(h.html(), /Entrada/);
    h.action('Conservar equipo').onPress();
    assert.deepEqual(h.destinations, ['aforo-detail']);
    assert.equal(h.mutations.length, 0);
  }
});

test('marco compartido usa fondo actual, navegación suave y bloqueo durante la operación', () => {
  const h = harness();
  const { homeTokens } = h.load(resolve(root, 'theme/home.js'));
  const tree = h.devices.Shell({ go() {}, title: 'Eliminar equipo', busy: true, back: 'aforo-detail' });
  assert.equal(tree.props.style.backgroundColor, homeTokens.background);
  const nav = React.Children.toArray(tree.props.children).find(child => child.type === h.ui.BottomNav);
  assert.equal(nav.props.appearance, 'soft');
  assert.equal(nav.props.active, 'panel');
  assert.equal(nav.props.disabled, true);
});

test('eliminación normal conserva contrato, no elimina al renderizar y espera confirmación', async () => {
  let finish;
  const h = harness('occupancy', () => new Promise(resolve => { finish = resolve; }));
  h.html();
  assert.equal(h.mutations.length, 0);
  const pending = h.action('Eliminar equipo').onPress();
  assert.equal(h.tree().props.busy, true);
  assert.equal(h.action('Conservar equipo').disabled, true);
  assert.deepEqual(h.mutations, [['deleteDevice', { deviceId: 'sensor-1', force: false }]]);
  assert.equal(h.destinations.length, 0);
  finish({ deleted: true }); await pending;
  assert.deepEqual(h.destinations, ['registered-devices']);
});

test('fallo de eliminación conserva equipo y retiro forzado requiere confirmación separada', async () => {
  let fail = true;
  const h = harness('occupancy', async () => {
    if (fail) throw new Error('Sin conexión');
    return { deleted: true };
  });
  await h.action('Eliminar equipo').onPress();
  assert.ok(h.context.device);
  assert.equal(h.destinations.length, 0);
  assert.match(h.html(), /Sin conexión/);
  h.action('Retirar solo el registro (equipo ausente)').onPress();
  assert.equal(h.mutations.length, 1);
  assert.match(h.html(), /El equipo conservará su identidad/);
  fail = false;
  await h.action('Confirmar retiro sin borrar identidad').onPress();
  assert.deepEqual(h.mutations[1], ['deleteDevice', { deviceId: 'sensor-1', force: true }]);
});

test('cámara y guía mantienen sus pantallas específicas ya rediseñadas', () => {
  const camera = harness('camera'), guide = harness('guide');
  assert.equal(camera.tree().type, camera.CameraPage);
  assert.equal(guide.tree().type, guide.GuidePage);
});

test('controles reales comparten tokens actuales, respetan cero y los botones no recortan texto', () => {
  const h = harness();
  const { controlStyles: styles } = h.load(resolve(root, 'theme/controls.js'));
  const { homeTokens: tokens } = h.load(resolve(root, 'theme/home.js'));
  assert.equal(styles.action.backgroundColor, tokens.primary);
  assert.equal(styles.action.borderRadius, 24);
  assert.equal(styles.action.minHeight, 48);
  assert.equal(styles.action.height, undefined);
  assert.equal(styles.notice.backgroundColor, tokens.soft);
  assert.equal(styles.input.minHeight, 52);
  assert.match(renderToStaticMarkup(React.createElement(h.ui.FieldCard, { label: 'Cantidad', value: 0 })), />0</);
  const button = h.ui.Primary({ children: 'Guardar', loading: true });
  assert.equal(button.props.disabled, true);
  assert.equal(button.props.accessibilityState.busy, true);
});

test('recuperación usa diseño de autenticación nuevo y vuelve a Login sin inventar envío de correo', () => {
  const h = harness();
  const Recovery = h.load(resolve(root, 'screens/auth/RecoveryScreen.js')).default;
  const html = renderToStaticMarkup(React.createElement(Recovery, { go() {} }));
  assert.match(html, /Recupera tu acceso/);
  assert.match(html, /todavía no está disponible/);
  assert.match(html, /Volver a iniciar sesión/);
});
