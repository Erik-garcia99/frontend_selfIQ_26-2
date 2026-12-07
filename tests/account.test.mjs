import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { profilePayload, profileSaveError, profileValues, validateProfile } from '../src/utils/profileForm.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const user = { id: 'person-1', role: 'owner', first_name: 'Ana', last_name: 'Pérez', email: 'ana@example.test', phone_number: null };

// Mismo enfoque de las pruebas del mapa: componentes reales, servicios aislados,
// hooks controlados para probar edición/guardado sin un teléfono o una cuenta real.
function harness({ accountUser = user, save = async payload => payload, refresh = async () => user } = {}) {
  const slots = [], effects = [], queued = [], cache = new Map(), destinations = [], writes = [];
  let cursor = 0;
  let seen = 0, signedOut = 0;
  const hooks = {
    ...React,
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!effects[i] || deps.some((dep, index) => dep !== effects[i].deps[index])) {
        queued.push(() => { effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: callback() }; });
      }
    },
  };
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename);
    cache.set(filename, mod);
    mod.filename = filename;
    mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return hooks;
      if (id === 'react-native') return require('react-native-web');
      if (id === 'react-native-svg') return { __esModule: true, default: 'svg', Path: 'path' };
      if (!id.startsWith('.')) return require(id);
      let path = resolve(dirname(filename), id);
      if (!extname(path)) path += '.js';
      if (path.endsWith('/context/AuthContext.js')) return {
        useAuth: () => ({ user: accountUser, signOut: () => { signedOut++; } }),
      };
      if (path.endsWith('/components/safeArea.js')) return { useSafeInsets: () => ({ bottom: 0 }) };
      if (path.endsWith('/utils/useAlertBadge.js')) return { useAlertBadge: () => ({ count: 3, markSeen: () => { seen += 1; } }) };
      if (path.endsWith('/services/settingsService.js')) return {
        updateProfile: (payload, token) => { writes.push({ payload, token }); return save(payload); },
      };
      if (/\.(png|jpg|jpeg)$/.test(path)) return { uri: 'asset.png', width: 24, height: 24 };
      if (path.endsWith('.json')) return require(path);
      return load(path);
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
  const ui = load(resolve(root, 'components/account.js'));
  const ProfileForm = load(resolve(root, 'screens/settings/ProfileSettingsScreen.js')).ProfileForm;
  const Settings = load(resolve(root, 'screens/settings/SettingsScreen.js')).default;
  const Logout = load(resolve(root, 'screens/settings/LogoutScreen.js')).default;
  const BottomNav = load(resolve(root, 'components/layout.js')).BottomNav;
  const go = route => destinations.push(route);
  return {
    ui, writes, destinations, BottomNav, go,
    get seen() { return seen; },
    profile() {
      cursor = 0;
      const tree = ProfileForm({ user: accountUser, accessToken: 'test-token', refreshUser: refresh, go });
      while (queued.length) queued.shift()();
      return tree;
    },
    settings: () => Settings({ go }),
    logout: () => {
      cursor = 0;
      const tree = Logout({ go });
      while (queued.length) queued.shift()();
      return tree;
    },
    html: tree => renderToStaticMarkup(tree),
    get signedOut() { return signedOut; },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

function find(tree, type, predicate = () => true) {
  if (!React.isValidElement(tree)) return null;
  if (tree.type === type && predicate(tree.props)) return tree.props;
  for (const child of React.Children.toArray(tree.props.children)) {
    const found = find(child, type, predicate);
    if (found) return found;
  }
  return null;
}
const field = (screen, label) => find(screen.profile(), screen.ui.AccountField, p => p.label === label);
const saveButton = screen => find(screen.profile(), screen.ui.AccountSave);

test('perfil conserva campos reales, teléfono vacío y contrato de guardado', () => {
  assert.equal(profileValues(user).phone_number, '');
  assert.deepEqual(profilePayload({
    first_name: ' Ana ', last_name: ' Pérez ', email: ' ANA@EXAMPLE.TEST ', phone_number: ' ',
  }), { first_name: 'Ana', last_name: 'Pérez', email: 'ana@example.test', phone_number: null });
  assert.deepEqual(validateProfile(profileValues(user)), {});
  assert.equal(Object.keys(validateProfile(profileValues(null))).length, 3);
});

test('Cuenta mantiene todos los accesos permitidos y no expone identificadores', () => {
  const screen = harness();
  const tree = screen.settings();
  const html = screen.html(tree);
  for (const label of ['Mi cuenta', 'Ana Pérez', 'ana@example.test', 'Datos personales', 'Notificaciones',
    'Seguridad y contraseña', 'Cerrar sesión']) {
    assert.ok(html.includes(label), label);
  }
  for (const label of ['Tokens', 'UUID', 'Sesión activa', 'person-1', 'próximamente']) assert.equal(html.includes(label), false);
  for (const [label, route] of [
    ['Datos personales', 'settings-profile'], ['Notificaciones', 'settings-notifications'],
    ['Seguridad y contraseña', 'settings-security'],
  ]) {
    find(tree, screen.ui.AccountRow, p => p.label === label).onPress();
    assert.equal(screen.destinations.at(-1), route);
  }
});

test('Cuenta respeta permisos sin perder opciones personales', () => {
  for (const role of ['employee', 'staff', 'rh', 'manager', 'gerencia', 'owner', 'sudo']) {
    const screen = harness({ accountUser: { ...user, role } });
    const html = screen.html(screen.settings());
    assert.equal(html.includes('Información de la tienda'), false);
    assert.equal(html.includes('Claves de registro'), false);
    assert.equal(html.includes('Personal y permisos'), false);
    assert.ok(html.includes('Datos personales'));
  }
});

test('formulario muestra datos reales, etiquetas y teléfono opcional sin contenido de muestra', () => {
  const screen = harness();
  const tree = screen.profile();
  assert.equal(field(screen, 'Nombres').value, 'Ana');
  assert.equal(field(screen, 'Teléfono (opcional)').value, '');
  assert.equal(field(screen, 'Teléfono (opcional)').placeholder, undefined);
  assert.equal(field(screen, 'Correo electrónico').keyboardType, 'email-address');
  assert.equal(field(screen, 'Teléfono (opcional)').keyboardType, 'phone-pad');
  assert.equal(tree.props.back, true);
  const html = screen.html(tree);
  assert.equal(html.includes('person-1'), false);
  assert.equal(html.includes('Sin teléfono registrado'), false);
});

test('validación junto al campo conserva lo escrito y no hace peticiones', async () => {
  const screen = harness();
  field(screen, 'Nombres').onChangeText(' ');
  field(screen, 'Correo electrónico').onChangeText('correo inválido');
  await saveButton(screen).onPress();
  assert.equal(screen.writes.length, 0);
  assert.equal(field(screen, 'Nombres').error, 'Escribe tu nombre.');
  assert.equal(field(screen, 'Correo electrónico').value, 'correo inválido');
  assert.ok(field(screen, 'Correo electrónico').error);
  field(screen, 'Correo electrónico').onChangeText('otra@example.test');
  assert.equal(field(screen, 'Correo electrónico').error, '');
});

test('guardar una sola vez ante doble toque y bloquear hasta terminar la actualización', async () => {
  let resolveSave, resolveRefresh;
  const screen = harness({
    save: () => new Promise(resolve => { resolveSave = resolve; }),
    refresh: () => new Promise(resolve => { resolveRefresh = resolve; }),
  });
  field(screen, 'Nombres').onChangeText(' Ana María ');
  const submit = saveButton(screen).onPress;
  const pending = submit();
  await submit();
  assert.equal(screen.writes.length, 1);
  assert.equal(screen.writes[0].payload.first_name, 'Ana María');
  assert.equal(screen.writes[0].token, 'test-token');
  assert.equal(saveButton(screen).loading, true);
  assert.equal(field(screen, 'Nombres').editable, false);
  resolveSave({ ...user, first_name: 'Ana María' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(screen.profile().props.busy, true);
  resolveRefresh(user);
  await pending;
  assert.equal(saveButton(screen).loading, false);
  assert.ok(screen.html(screen.profile()).includes('Cambios guardados.'));
  assert.equal(field(screen, 'Nombres').value, 'Ana María');
});

test('fallo al guardar conserva datos y permite corregir o reintentar sin éxito ficticio', async () => {
  let failing = true;
  const screen = harness({ save: async payload => {
    if (failing) throw { status: 409, message: 'SQL private-internal' };
    return payload;
  } });
  field(screen, 'Correo electrónico').onChangeText('nuevo@example.test');
  await saveButton(screen).onPress();
  let html = screen.html(screen.profile());
  assert.ok(html.includes('Ese correo ya está en uso'));
  assert.equal(html.includes('SQL'), false);
  assert.equal(html.includes('Cambios guardados.'), false);
  assert.equal(field(screen, 'Correo electrónico').value, 'nuevo@example.test');
  assert.equal(saveButton(screen).loading, false);
  failing = false;
  await saveButton(screen).onPress();
  html = screen.html(screen.profile());
  assert.ok(html.includes('Cambios guardados.'));
});

test('releer cuenta falla después de guardar: no deshace un guardado confirmado', async () => {
  const screen = harness({ refresh: async () => { throw new Error('Sin red'); } });
  await saveButton(screen).onPress();
  assert.ok(screen.html(screen.profile()).includes('Cambios guardados.'));
});

test('respuesta tras salir no modifica el formulario desmontado', async () => {
  let resolveSave;
  const screen = harness({ save: () => new Promise(resolve => { resolveSave = resolve; }) });
  const pending = saveButton(screen).onPress();
  screen.unmount();
  resolveSave({ ...user, first_name: 'Otra respuesta' });
  await pending;
  assert.equal(field(screen, 'Nombres').value, 'Ana');
});

test('navegación suave conserva contador de alertas y bloquea salida durante guardado', () => {
  const screen = harness();
  let tree = screen.BottomNav({ go: screen.go, active: 'settings', appearance: 'soft' });
  let buttons = React.Children.toArray(tree.props.children);
  assert.equal(buttons[3].props.accessibilityState.selected, true);
  assert.equal(buttons[2].props.accessibilityLabel, 'Alertas, 3 nuevas');
  buttons[2].props.onPress();
  assert.deepEqual(screen.destinations, ['alerts']);
  assert.equal(screen.seen, 1);
  tree = screen.BottomNav({ go: screen.go, active: 'settings', appearance: 'soft', disabled: true });
  buttons = React.Children.toArray(tree.props.children);
  buttons[0].props.onPress();
  assert.equal(buttons[0].props.disabled, true);
  assert.deepEqual(screen.destinations, ['alerts']);
});

test('los errores de guardado usan texto cotidiano sin mensajes internos', () => {
  for (const status of [0, 400, 401, 403, 409, 422, 500, 502]) {
    const message = profileSaveError({ status, message: 'SQL HTTP internal' });
    assert.equal(/SQL|HTTP|internal/.test(message), false);
  }
});

test('la confirmación del personal usa el marco de Cuenta y conserva cancelar y doble toque', () => {
  const screen = harness();
  const tree = screen.logout();
  const html = screen.html(tree);
  for (const text of ['Cerrar sesión', '¿Quieres cerrar sesión?', 'iniciar sesión de nuevo',
    'Sí, cerrar sesión', 'Cancelar']) {
    assert.ok(html.includes(text), text);
  }
  assert.match(html, /Volver a Mi cuenta/);
  assert.doesNotMatch(html, /Administra el acceso desde este dispositivo/);
  find(tree, screen.ui.LogoutConfirm).onCancel();
  assert.equal(screen.destinations.at(-1), 'settings');
  assert.equal(screen.signedOut, 0);
  find(screen.logout(), screen.ui.LogoutConfirm).onConfirm();
  assert.equal(screen.signedOut, 1);
  find(screen.logout(), screen.ui.LogoutConfirm).onConfirm();
  assert.equal(screen.signedOut, 1);
});
