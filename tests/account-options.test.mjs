import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { passwordErrors, preferencesChanged, validPreferences } from '../src/utils/accountOptions.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const sourceCache = new Map();
const prefs = { lowStock: false, capacity: true, temperature: true, offline: false, sound: false };
const flush = async () => { await new Promise(done => setImmediate(done)); };
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness(screen, options = {}) {
  const slots = [], effects = [], queued = [], modules = new Map();
  const reads = [], writes = [], changes = [], routes = [];
  let cursor = 0, disposed = false, lateWrites = 0;
  const auth = { user: { id: 'person-1' }, accessToken: 'token-1' };
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => {
        if (disposed) lateWrites++;
        slots[index] = typeof value === 'function' ? value(slots[index]) : value;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(callback, deps) {
      const index = cursor++;
      if (!effects[index] || deps.some((value, i) => value !== effects[index].deps[i])) {
        queued.push(() => { effects[index]?.cleanup?.(); effects[index] = { deps, cleanup: callback() }; });
      }
    },
  };
  const wrappers = {
    AccountPage: ({ title, children }) => React.createElement('main', null, title, children),
    AccountSection: ({ title, children }) => React.createElement('section', null, title, children),
    AccountField: ({ label, value, error, hint, secureTextEntry }) => React.createElement('label', null,
      label, React.createElement('input', { value, readOnly: true, type: secureTextEntry ? 'password' : 'text' }),
      error || hint),
  };
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename);
    modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return {
        StyleSheet: { create: value => value, hairlineWidth: 1 },
        View: ({ children }) => React.createElement('div', null, children),
        Text: ({ children }) => React.createElement('span', null, children),
        ActivityIndicator: () => null,
        Pressable: ({ children, disabled, accessibilityLabel }) => React.createElement('button', { disabled, 'aria-label': accessibilityLabel }, children),
        Switch: ({ value, disabled }) => React.createElement('input', { type: 'checkbox', checked: value, disabled, readOnly: true }),
      };
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => auth };
      if (id.endsWith('/components/account')) return wrappers;
      if (id.endsWith('/DetailsIcon') || id === './DetailsIcon') return { __esModule: true, default: () => null };
      if (id.endsWith('/services/settingsService')) return {
        getNotificationPreferences: async token => { reads.push(token); return options.read ? options.read(token) : { ...prefs }; },
        saveNotificationPreferences: async (payload, token) => { writes.push([payload, token]); return options.save ? options.save(payload, token) : { ...payload }; },
        changePassword: async (...args) => { changes.push(args); return options.change ? options.change(...args) : { message: 'Contraseña actualizada' }; },
      };
      if (!id.startsWith('.')) return require(id);
      let path = resolve(dirname(filename), id);
      if (!extname(path)) path += '.js';
      return load(path);
    };
    if (!sourceCache.has(filename)) sourceCache.set(filename, transformSync(readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false,
      plugins: [
        [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
        expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
      ],
    }).code);
    mod._compile(sourceCache.get(filename), filename);
    return mod.exports;
  }
  const exports = load(resolve(root, `screens/settings/${screen}.js`));
  const Form = exports.NotificationsForm || exports.PasswordForm;
  function render() {
    cursor = 0;
    const tree = Form({ accessToken: auth.accessToken, go: route => routes.push(route) });
    queued.splice(0).forEach(effect => effect());
    return tree;
  }
  function find(predicate, node = render()) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (typeof node.type === 'function') return find(predicate, node.type(node.props));
    for (const child of React.Children.toArray(node.props.children)) {
      const found = find(predicate, child);
      if (found) return found;
    }
    return null;
  }
  function action(label) {
    const node = find(node => node.props.onPress && (node.props.children === label || node.props.label === label || node.props.accessibilityLabel === label));
    assert.ok(node, `Falta acción ${label}`);
    return node;
  }
  function field(label) {
    const node = find(node => node.props.label === label && node.props.onChangeText);
    assert.ok(node, `Falta campo ${label}`);
    return node;
  }
  return {
    reads, writes, changes, routes, auth, render, action, field,
    find, lateWrites: () => lateWrites,
    html: () => renderToStaticMarkup(render()),
    defaultElement: () => exports.default({ go: () => {} }),
    unmount() { effects.forEach(effect => effect?.cleanup?.()); disposed = true; },
    async loaded() { render(); await flush(); return render(); },
  };
}

function fillPassword(h, values = {}) {
  const form = { current: 'old-password', next: 'new-password', confirmation: 'new-password', ...values };
  for (const [key, label] of [['current', 'Contraseña actual'], ['next', 'Nueva contraseña'], ['confirmation', 'Confirmar nueva contraseña']]) {
    h.field(label).props.onChangeText(form[key]);
  }
}

test('modelo de preferencias distingue falso real de datos ausentes o incompletos', () => {
  assert.equal(validPreferences(prefs), true);
  assert.equal(preferencesChanged(prefs, { ...prefs, sound: true }), true);
  assert.equal(preferencesChanged(prefs, { ...prefs }), false);
  for (const value of [null, {}, { ...prefs, sound: undefined }, { ...prefs, sound: 'false' }]) {
    assert.equal(validPreferences(value), false);
    assert.equal(preferencesChanged(value, prefs), false);
  }
});

test('contraseña conserva reglas existentes sin imponer símbolos ni recortar espacios', () => {
  assert.deepEqual(passwordErrors({ current: 'old', next: '12345678', confirmation: '12345678' }), {});
  assert.deepEqual(passwordErrors({ current: ' old ', next: ' new password ', confirmation: ' new password ' }), {});
  assert.ok(passwordErrors({ current: '', next: 'short', confirmation: '' }).current);
  assert.ok(passwordErrors({ current: '12345678', next: '12345678', confirmation: '12345678' }).next);
  assert.ok(passwordErrors({ current: 'old', next: '12345678', confirmation: 'different' }).confirmation);
});

test('notificaciones usa marco de Cuenta y no dibuja preferencias de sustitución mientras carga', async () => {
  const response = deferred();
  const h = harness('NotificationsSettingsScreen', { read: () => response.promise });
  assert.match(h.html(), /Cargando preferencias/);
  assert.doesNotMatch(h.html(), /type="checkbox"|Guardar preferencias/);
  assert.equal(h.render().props.back, true);
  response.resolve(prefs); await flush();
  assert.match(h.html(), /Avisos de tu tienda|Sonido/);
  assert.equal(h.action('Productos con nivel bajo').props.accessibilityState.checked, false);
  assert.equal(h.action('Equipos sin conexión').props.accessibilityState.checked, false);
  assert.equal(h.action('Guardar preferencias').props.disabled, true);
});

test('notificaciones diferencia error e información incompleta y permite reintentar', async () => {
  for (const first of [new Error('HTTP SQL privado'), {}]) {
    let failed = true;
    const h = harness('NotificationsSettingsScreen', { read: () => {
      if (failed && first instanceof Error) throw first;
      return failed ? first : prefs;
    } });
    await h.loaded();
    assert.match(h.html(), /No pudimos cargar tus preferencias/);
    assert.doesNotMatch(h.html(), /SQL privado|type="checkbox"|Guardar preferencias/);
    failed = false;
    h.action('Reintentar').props.onPress();
    await h.loaded();
    assert.equal(h.action('Productos con nivel bajo').props.accessibilityState.checked, false);
    assert.equal(h.reads.length, 2);
  }
});

test('notificaciones conserva los cinco campos reales y guarda/confirmación en contexto', async () => {
  const h = harness('NotificationsSettingsScreen');
  await h.loaded();
  h.action('Sonido de los avisos').props.onPress();
  await h.action('Guardar preferencias').props.onPress();
  assert.deepEqual(h.writes, [[{ ...prefs, sound: true }, 'token-1']]);
  assert.match(h.html(), /Preferencias guardadas/);
  assert.equal(h.action('Guardar preferencias').props.disabled, true);
  assert.deepEqual(h.routes, []);
});

test('revertir un cambio en preferencias no habilita un guardado innecesario', async () => {
  const h = harness('NotificationsSettingsScreen'); await h.loaded();
  h.action('Productos con nivel bajo').props.onPress();
  assert.equal(h.action('Guardar preferencias').props.disabled, false);
  h.action('Productos con nivel bajo').props.onPress();
  assert.equal(h.action('Guardar preferencias').props.disabled, true);
  await h.action('Guardar preferencias').props.onPress();
  assert.equal(h.writes.length, 0);
});

test('notificaciones bloquea doble toque, controles y navegación durante guardado', async () => {
  const response = deferred();
  const h = harness('NotificationsSettingsScreen', { save: () => response.promise });
  await h.loaded(); h.action('Sonido de los avisos').props.onPress();
  const first = h.action('Guardar preferencias').props.onPress();
  const second = h.action('Guardar preferencias').props.onPress();
  assert.equal(h.writes.length, 1);
  assert.equal(h.render().props.busy, true);
  assert.equal(h.action('Sonido de los avisos').props.disabled, true);
  h.render().props.go('settings');
  assert.deepEqual(h.routes, []);
  response.resolve({ ...prefs, sound: true }); await Promise.all([first, second]);
  assert.match(h.html(), /Preferencias guardadas/);
});

test('notificaciones guarda el borrador tras fallo o respuesta inválida, sin fingir éxito', async () => {
  for (const save of [async () => { throw new Error('private SQL'); }, async () => ({})]) {
    const h = harness('NotificationsSettingsScreen', { save }); await h.loaded();
    h.action('Sonido de los avisos').props.onPress();
    await h.action('Guardar preferencias').props.onPress();
    assert.match(h.html(), /No pudimos confirmar/);
    assert.doesNotMatch(h.html(), /Preferencias guardadas|private SQL/);
    assert.equal(h.action('Sonido de los avisos').props.accessibilityState.checked, true);
    assert.equal(h.action('Guardar preferencias').props.disabled, false);
  }
});

test('renovar token no borra el borrador de notificaciones y guardar usa el acceso nuevo', async () => {
  const h = harness('NotificationsSettingsScreen'); await h.loaded();
  h.action('Sonido de los avisos').props.onPress();
  h.auth.accessToken = 'token-2';
  h.render();
  assert.equal(h.reads.length, 1);
  await h.action('Guardar preferencias').props.onPress();
  assert.equal(h.writes[0][1], 'token-2');
  assert.equal(h.writes[0][0].sound, true);
});

test('salir de notificaciones descarta respuestas tardías de carga y guardado', async () => {
  const load = deferred();
  const h = harness('NotificationsSettingsScreen', { read: () => load.promise });
  h.render(); h.unmount();
  load.resolve(prefs); await flush();
  assert.equal(h.lateWrites(), 0);
  const save = deferred();
  const h2 = harness('NotificationsSettingsScreen', { save: () => save.promise });
  await h2.loaded(); h2.action('Sonido de los avisos').props.onPress();
  const pending = h2.action('Guardar preferencias').props.onPress(); h2.unmount();
  save.resolve({ ...prefs, sound: true }); await pending;
  assert.equal(h2.lateWrites(), 0);
});

test('seguridad comparte marco y campos de Cuenta, mantiene secreto y autofill adecuado', () => {
  const h = harness('SecuritySettingsScreen');
  assert.equal(h.render().props.title, 'Seguridad y contraseña');
  assert.equal(h.render().props.back, true);
  for (const label of ['Contraseña actual', 'Nueva contraseña', 'Confirmar nueva contraseña']) {
    const field = h.field(label).props;
    assert.equal(field.secureTextEntry, true);
    assert.equal(field.autoCorrect, false);
    assert.equal(field.autoCapitalize, 'none');
    assert.equal(field.autoComplete, label === 'Contraseña actual' ? 'current-password' : 'new-password');
  }
  assert.doesNotMatch(h.html(), /Escribe tu contraseña actual|Las contraseñas no coinciden/);
});

test('seguridad valida al guardar y muestra el error junto al campo sin enviar solicitudes', async () => {
  const h = harness('SecuritySettingsScreen');
  await h.action('Actualizar contraseña').props.onPress();
  assert.ok(h.field('Contraseña actual').props.error);
  assert.ok(h.field('Nueva contraseña').props.error);
  assert.ok(h.field('Confirmar nueva contraseña').props.error);
  assert.equal(h.changes.length, 0);
  fillPassword(h, { next: 'old-password', confirmation: 'old-password' });
  await h.action('Actualizar contraseña').props.onPress();
  assert.match(h.field('Nueva contraseña').props.error, /distinta/);
  fillPassword(h, { confirmation: 'different' });
  await h.action('Actualizar contraseña').props.onPress();
  assert.match(h.field('Confirmar nueva contraseña').props.error, /no coinciden/);
  assert.equal(h.changes.length, 0);
});

test('seguridad confirma en contexto y limpia campos solo después de la respuesta', async () => {
  const response = deferred();
  const h = harness('SecuritySettingsScreen', { change: () => response.promise });
  fillPassword(h, { current: ' old password ', next: ' new password ', confirmation: ' new password ' });
  const pending = h.action('Actualizar contraseña').props.onPress();
  assert.equal(h.field('Contraseña actual').props.value, ' old password ');
  assert.deepEqual(h.changes, [[' old password ', ' new password ', 'token-1']]);
  response.resolve({ message: 'Contraseña actualizada' }); await pending;
  for (const label of ['Contraseña actual', 'Nueva contraseña', 'Confirmar nueva contraseña']) {
    assert.equal(h.field(label).props.value, '');
  }
  assert.match(h.html(), /Contraseña actualizada/);
  assert.deepEqual(h.routes, []);
});

test('seguridad bloquea doble toque y navegación mientras cambia la contraseña', async () => {
  const response = deferred();
  const h = harness('SecuritySettingsScreen', { change: () => response.promise });
  fillPassword(h);
  const first = h.action('Actualizar contraseña').props.onPress();
  const second = h.action('Actualizar contraseña').props.onPress();
  assert.equal(h.changes.length, 1);
  assert.equal(h.field('Contraseña actual').props.editable, false);
  assert.equal(h.render().props.busy, true);
  h.render().props.go('settings');
  assert.deepEqual(h.routes, []);
  response.resolve({ message: 'ok' }); await Promise.all([first, second]);
});

test('seguridad conserva formulario ante rechazo, red caída o falta de confirmación', async () => {
  for (const change of [
    async () => { throw Object.assign(new Error('private backend'), { status: 400 }); },
    async () => { throw new Error('private network'); }, async () => ({}),
  ]) {
    const h = harness('SecuritySettingsScreen', { change });
    fillPassword(h); await h.action('Actualizar contraseña').props.onPress();
    assert.equal(h.field('Nueva contraseña').props.value, 'new-password');
    assert.doesNotMatch(h.html(), /Contraseña actualizada|private backend|private network/);
    assert.ok(h.field('Contraseña actual').props.error || h.html().includes('No pudimos confirmar'));
  }
});

test('recuperación de acceso conserva ayuda real sin prometer correos ni otra función', () => {
  const h = harness('SecuritySettingsScreen');
  assert.doesNotMatch(h.html(), /Pide a un administrador/);
  h.action('¿Olvidaste tu contraseña?').props.onPress();
  assert.match(h.html(), /Pide a un administrador/);
  assert.match(h.html(), /recuperación por correo no está disponible/);
  assert.ok(h.find(node => node.props.onPress && node.props.accessibilityState?.expanded === true));
  assert.equal(h.changes.length, 0);
});

test('salir de seguridad no actualiza la pantalla con un resultado tardío', async () => {
  const response = deferred();
  const h = harness('SecuritySettingsScreen', { change: () => response.promise });
  fillPassword(h);
  const pending = h.action('Actualizar contraseña').props.onPress(); h.unmount();
  response.resolve({ message: 'ok' }); await pending;
  assert.equal(h.lateWrites(), 0);
});

test('ambos formularios reinician su identidad al cambiar de cuenta y vuelven a Mi cuenta', () => {
  for (const screen of ['NotificationsSettingsScreen', 'SecuritySettingsScreen']) {
    const h = harness(screen);
    assert.equal(h.defaultElement().key, 'person-1');
    h.auth.user.id = 'person-2';
    assert.equal(h.defaultElement().key, 'person-2');
    h.render().props.go('settings');
    assert.deepEqual(h.routes, ['settings']);
  }
});

test('servicio real conecta cambio de contraseña al endpoint existente sin enviar confirmación ni recortar', async () => {
  const calls = [];
  globalThis.__accountSettingsRequest = async (...args) => { calls.push(args); return { message: 'ok' }; };
  const source = readFileSync(resolve(root, 'services/settingsService.js'), 'utf8')
    .replace("import { apiRequest } from './http';", 'const apiRequest = globalThis.__accountSettingsRequest;');
  const service = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  delete globalThis.__accountSettingsRequest;
  await service.changePassword(' old password ', ' new password ', 'test-token');
  assert.deepEqual(calls[0], ['/auth/change-password', {
    method: 'POST', accessToken: 'test-token',
    body: { current_password: ' old password ', new_password: ' new password ' },
  }]);
});
