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
const cache = new Map();
const user = { id: 'customer-1', role: 'customer', first_name: 'Ana', last_name: 'Pérez', email: 'ana@example.test', phone_number: null };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

function harness(screen = 'account', options = {}) {
  const slots = [], effects = [], queued = [], modules = new Map(), writes = [], passwords = [], routes = [];
  let cursor = 0, disposed = false, lateWrites = 0, signedOut = 0, backCalls = 0, refreshes = 0;
  const auth = {
    user: options.user || { ...user }, accessToken: 'customer-token',
    signOut: () => { signedOut++; },
    refreshUser: async () => { refreshes++; return options.refresh ? options.refresh() : auth.user; },
  };
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => { if (disposed) lateWrites++; slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
    },
    useEffect(callback, deps) {
      const i = cursor++;
      if (!effects[i] || deps.some((value, j) => value !== effects[i].deps[j])) queued.push(() => {
        effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: callback() };
      });
    },
  };
  const wrap = ({ children }) => React.createElement('div', null, children);
  const native = {
    StyleSheet: { create: value => value, hairlineWidth: 1 },
    View: wrap, ScrollView: wrap,
    Text: ({ children }) => React.createElement('span', null, children),
    Image: () => null,
    Pressable: ({ children, disabled, accessibilityLabel, onPress }) => React.createElement('button',
      { disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
    TextInput: ({ accessibilityLabel, value, editable, secureTextEntry }) => React.createElement('input',
      { 'aria-label': accessibilityLabel, value, readOnly: true, disabled: editable === false, type: secureTextEntry ? 'password' : 'text' }),
  };
  const ClientBottomNav = ({ go, active, disabled }) => React.createElement('nav', { 'data-role': 'client', 'data-active': active },
    [['home', 'Inicio'], ['search', 'Buscar'], ['map', 'Mapa'], ['purchases', 'Compras'], ['profile', 'Perfil']]
      .map(([id, label]) => React.createElement(native.Pressable, { key: id, accessibilityLabel: label, disabled, onPress: () => { if (!disabled) go(id); } }, label)));
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename); modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return native;
      if (id === 'react-native-svg') return { __esModule: true, default: () => null, Path: () => null };
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => auth };
      if (id.endsWith('/components/layout') || id === './layout') return {
        ClientBottomNav, BottomNav: () => assert.fail('Un cliente no debe montar la navegación del personal'),
      };
      if (id.endsWith('/safeArea') || id === './safeArea') return { useSafeInsets: () => ({ top: 24, bottom: 20 }) };
      if (id.endsWith('/ArrowUpRight') || id.endsWith('/DetailsIcon') || id === './ArrowUpRight' || id === './DetailsIcon') return { __esModule: true, default: () => null };
      if (id.endsWith('/services/settingsService')) return {
        updateProfile: async (payload, token) => {
          writes.push([payload, token]);
          return options.save ? options.save(payload, token) : { ...auth.user, ...payload };
        },
        changePassword: async (...args) => {
          passwords.push(args);
          return options.password ? options.password(...args) : { message: 'Cambio confirmado' };
        },
      };
      if (id.endsWith('/theme/assets')) return { clientNavIcons: {} };
      if (id.endsWith('/utils/useAlertBadge')) return { useAlertBadge: () => assert.fail('Cliente no consulta alertas del personal') };
      if (!id.startsWith('.')) return require(id);
      let path = resolve(dirname(filename), id); if (!extname(path)) path += '.js';
      return load(path);
    };
    if (!cache.has(filename)) cache.set(filename, transformSync(readFileSync(filename, 'utf8'), {
      filename, babelrc: false, configFile: false,
      plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
    }).code);
    mod._compile(cache.get(filename), filename);
    return mod.exports;
  }
  const account = load(resolve(root, 'screens/customer/CustomerProfileScreen.js'));
  const go = route => routes.push(route), back = () => { backCalls++; };
  const entry = {
    account: account.default, details: account.CustomerDetailsScreen,
    security: account.CustomerSecurityScreen, privacy: account.CustomerPrivacyScreen,
    logout: account.CustomerLogoutScreen,
  }[screen];
  const wrapper = () => entry({ go, back });
  function render() {
    cursor = 0;
    const element = wrapper();
    const tree = screen === 'details' || screen === 'security' ? element.type(element.props) : element;
    queued.splice(0).forEach(effect => effect());
    return tree;
  }
  function find(predicate, node = render()) {
    if (!React.isValidElement(node)) return null;
    if (predicate(node)) return node;
    if (typeof node.type === 'function') return find(predicate, node.type(node.props));
    for (const child of React.Children.toArray(node.props.children)) {
      const found = find(predicate, child); if (found) return found;
    }
    return null;
  }
  const text = node => typeof node === 'string' ? node
    : React.isValidElement(node) ? React.Children.toArray(node.props.children).map(text).join('') : '';
  return {
    auth, writes, passwords, routes, wrapper, render, find,
    html: () => renderToStaticMarkup(render()),
    get signedOut() { return signedOut; }, get backCalls() { return backCalls; },
    get refreshes() { return refreshes; }, get lateWrites() { return lateWrites; },
    field(label) {
      const node = find(node => node.props.label === label && 'value' in node.props);
      assert.ok(node, `Falta campo ${label}`); return node.props;
    },
    action(label) {
      const node = find(node => node.props.onPress && (node.props.label === label || node.props.accessibilityLabel === label || React.Children.toArray(node.props.children).map(text).join('') === label));
      assert.ok(node, `Falta acción ${label}`); return node.props;
    },
    realClientNav: () => load(resolve(root, 'components/layout.js')).ClientBottomNav,
    unmount() { effects.forEach(effect => effect?.cleanup?.()); disposed = true; },
  };
}

const fillPassword = h => {
  h.field('Contraseña actual').onChangeText('old-password');
  h.field('Nueva contraseña').onChangeText('new-password');
  h.field('Confirmar nueva contraseña').onChangeText('new-password');
};

test('R13 Mi cuenta comparte identidad y opciones, sin administración ni preferencias operativas ficticias', () => {
  const h = harness();
  const html = h.html();
  for (const text of ['Mi cuenta', 'Ana Pérez', 'ana@example.test', 'Cliente', 'Datos personales', 'Seguridad y contraseña', 'Preferencias de avisos', 'Privacidad', 'Cerrar sesión']) assert.ok(html.includes(text), text);
  assert.match(html, /data-role="client" data-active="profile"/);
  assert.doesNotMatch(html, /Notificaciones|Equipos sin conexión|Tokens|Personal y permisos|customer-1|próximamente/);
  for (const [label, route] of [['Datos personales', 'profile-details'], ['Seguridad y contraseña', 'profile-security'], ['Preferencias de avisos', 'profile-notifications'], ['Privacidad', 'profile-privacy']]) {
    h.action(label).onPress(); assert.equal(h.routes.at(-1), route);
  }
});

test('cliente reutiliza los formularios del personal con identidad aislada y navegación propia', () => {
  for (const screen of ['details', 'security']) {
    const h = harness(screen);
    const wrapper = h.wrapper();
    assert.equal(wrapper.key, user.id);
    assert.equal(wrapper.props.pageProps.active, 'profile');
    assert.equal(wrapper.props.pageProps.backRoute, 'profile');
    assert.equal(wrapper.props.accessToken, 'customer-token');
    const html = h.html();
    assert.match(html, /data-role="client"/);
    assert.doesNotMatch(html, /data-role="staff"/);
    h.action('Volver a Mi cuenta').onPress();
    assert.equal(h.backCalls, 1);
  }
});

test('Datos personales conserva nombre, apellidos, teléfono opcional vacío y correo de solo lectura', () => {
  const h = harness('details');
  assert.equal(h.field('Nombres').value, 'Ana');
  assert.equal(h.field('Apellidos').value, 'Pérez');
  assert.equal(h.field('Teléfono (opcional)').value, '');
  assert.equal(h.field('Correo electrónico').editable, false);
  assert.equal(h.field('Correo electrónico').onChangeText, undefined);
  assert.equal(h.field('Correo electrónico').hint, undefined);
  assert.equal(h.field('Teléfono (opcional)').keyboardType, 'phone-pad');
});

test('guardar cliente no envía correo ni amplía capacidades; confirma en contexto tras respuesta', async () => {
  const h = harness('details');
  h.field('Nombres').onChangeText(' Ana María ');
  await h.action('Guardar cambios').onPress();
  assert.deepEqual(h.writes, [[{ first_name: 'Ana María', last_name: 'Pérez', phone_number: null }, 'customer-token']]);
  assert.match(h.html(), /Cambios guardados/);
  assert.equal(h.field('Correo electrónico').value, user.email);
  assert.equal(h.refreshes, 1);
  assert.deepEqual(h.routes, []);
});

test('cliente valida junto al campo, conserva borrador ante fallo y puede reintentar', async () => {
  let fails = true;
  const h = harness('details', { save: payload => {
    if (fails) throw new Error('HTTP SQL privado');
    return { ...user, ...payload };
  } });
  h.field('Nombres').onChangeText(' ');
  await h.action('Guardar cambios').onPress();
  assert.equal(h.writes.length, 0);
  assert.ok(h.field('Nombres').error);
  h.field('Nombres').onChangeText('Ana María');
  await h.action('Guardar cambios').onPress();
  assert.equal(h.field('Nombres').value, 'Ana María');
  assert.match(h.html(), /No pudimos guardar/);
  assert.doesNotMatch(h.html(), /SQL privado|Cambios guardados/);
  fails = false; await h.action('Guardar cambios').onPress();
  assert.match(h.html(), /Cambios guardados/);
});

test('guardado cliente bloquea doble toque, edición, Volver y barra hasta completar la solicitud', async () => {
  const response = deferred();
  const h = harness('details', { save: () => response.promise });
  const change = h.field('Nombres').onChangeText;
  const back = h.action('Volver a Mi cuenta').onPress;
  const submit = h.action('Guardar cambios').onPress;
  const pending = submit(); await submit(); change('Cambio durante guardado'); back();
  assert.equal(h.writes.length, 1);
  assert.equal(h.field('Nombres').value, 'Ana');
  assert.equal(h.action('Volver a Mi cuenta').disabled, true);
  assert.equal(h.action('Inicio').disabled, true);
  assert.equal(h.backCalls, 0);
  response.resolve(user); await pending;
  assert.equal(h.action('Inicio').disabled, false);
});

test('error al releer la cuenta no transforma un guardado confirmado en fallo', async () => {
  const h = harness('details', { refresh: () => { throw new Error('Sin red'); } });
  await h.action('Guardar cambios').onPress();
  assert.match(h.html(), /Cambios guardados/);
});

test('Seguridad mantiene campos protegidos, autofill y validación sin enviar datos inválidos', async () => {
  const h = harness('security');
  for (const label of ['Contraseña actual', 'Nueva contraseña', 'Confirmar nueva contraseña']) assert.equal(h.field(label).secureTextEntry, true);
  assert.equal(h.field('Contraseña actual').autoComplete, 'current-password');
  assert.equal(h.field('Nueva contraseña').autoComplete, 'new-password');
  await h.action('Actualizar contraseña').onPress();
  assert.equal(h.passwords.length, 0);
  assert.ok(h.field('Contraseña actual').error);
});

test('cambio real de contraseña usa servicio compartido, conserva campos ante fallo y limpia al confirmar', async () => {
  let fails = true;
  const h = harness('security', { password: () => {
    if (fails) throw { status: 400, message: 'interno' };
    return { message: 'Cambio confirmado' };
  } });
  fillPassword(h);
  await h.action('Actualizar contraseña').onPress();
  assert.equal(h.field('Nueva contraseña').value, 'new-password');
  assert.ok(h.field('Contraseña actual').error);
  assert.doesNotMatch(h.html(), /Úsala la próxima vez|interno/);
  fails = false; await h.action('Actualizar contraseña').onPress();
  assert.deepEqual(h.passwords.at(-1), ['old-password', 'new-password', 'customer-token']);
  assert.equal(h.field('Nueva contraseña').value, '');
  assert.match(h.html(), /Contraseña actualizada/);
});

test('cambiar contraseña bloquea doble envío y navegación del cliente', async () => {
  const response = deferred();
  const h = harness('security', { password: () => response.promise });
  fillPassword(h);
  const submit = h.action('Actualizar contraseña').onPress;
  const back = h.action('Volver a Mi cuenta').onPress;
  const pending = submit(); await submit(); back();
  assert.equal(h.passwords.length, 1);
  assert.equal(h.backCalls, 0);
  assert.equal(h.action('Inicio').disabled, true);
  response.resolve({ message: 'Cambio confirmado' }); await pending;
  assert.equal(h.action('Inicio').disabled, false);
});

test('respuestas tardías de datos personales y contraseña no actualizan vistas desmontadas', async () => {
  for (const screen of ['details', 'security']) {
    const response = deferred();
    const h = harness(screen, { save: () => response.promise, password: () => response.promise });
    if (screen === 'security') fillPassword(h);
    const pending = h.action(screen === 'security' ? 'Actualizar contraseña' : 'Guardar cambios').onPress();
    h.unmount();
    response.resolve(screen === 'security' ? { message: 'Cambio confirmado' } : user);
    await pending;
    assert.equal(h.lateWrites, 0);
  }
});

test('Privacidad conserva contenido y retorno; cerrar sesión pide confirmación antes de invocar el método existente', () => {
  const privacy = harness('privacy');
  const html = privacy.html();
  for (const text of ['Privacidad', 'teléfono opcional', 'eliminación o anonimización', 'personal de la tienda']) assert.ok(html.includes(text), text);
  privacy.action('Volver a Mi cuenta').onPress();
  assert.equal(privacy.backCalls, 1);
  const account = harness();
  account.action('Cerrar sesión').onPress();
  assert.equal(account.signedOut, 0);
  assert.equal(account.routes.at(-1), 'profile-logout');
});

test('la confirmación del cliente usa la pieza compartida y conserva cancelar y doble toque', () => {
  const h = harness('logout');
  const html = h.html();
  for (const text of ['Cerrar sesión', '¿Quieres cerrar sesión?', 'iniciar sesión de nuevo', 'Sí, cerrar sesión', 'Cancelar']) {
    assert.ok(html.includes(text), text);
  }
  assert.match(html, /data-role="client" data-active="profile"/);
  h.action('Cancelar').onPress();
  assert.equal(h.backCalls, 1);
  assert.equal(h.signedOut, 0);
  h.action('Sí, cerrar sesión').onPress();
  assert.equal(h.signedOut, 1);
  h.action('Sí, cerrar sesión').onPress();
  assert.equal(h.signedOut, 1);
});

test('barra real de cliente respeta bloqueo y conserva sus cinco destinos', () => {
  const h = harness();
  const Nav = h.realClientNav();
  let calls = 0;
  const tree = Nav({ active: 'profile', disabled: true, go: () => calls++ });
  const buttons = React.Children.toArray(tree.props.children);
  assert.equal(buttons.length, 5);
  for (const button of buttons) {
    assert.equal(button.props.disabled, true);
    button.props.onPress();
  }
  assert.equal(calls, 0);
});

test('navegador abre las tres vistas de Cuenta, vuelve al origen y no admite rutas del personal', () => {
  const filename = resolve(root, 'app/AppNavigator.js');
  const slots = [];
  let cursor = 0;
  const account = {
    __esModule: true, default: () => null, CustomerDetailsScreen: () => null,
    CustomerSecurityScreen: () => null, CustomerPrivacyScreen: () => null,
    CustomerLogoutScreen: () => null,
  };
  const mod = new Module(filename);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === 'react') return {
      ...React,
      useState(initial) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = initial;
        return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
      },
    };
    if (id.endsWith('/CustomerProfileScreen')) return account;
    if (id.endsWith('/context/AuthContext')) return { useAuth: () => ({ accessToken: 'token' }) };
    if (id.endsWith('/context/CustomerInboxContext')) return { CustomerInboxProvider: ({ children }) => children };
    if (id.startsWith('.')) return { __esModule: true, default: () => null };
    return require(id);
  };
  mod._compile(transformSync(`${readFileSync(filename, 'utf8')}\nexport { CustomerNavigator, customerScreens };`, {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code, filename);
  const render = () => { cursor = 0; return mod.exports.CustomerNavigator().props.children; };
  render().props.go('profile');
  for (const [route, Component] of [
    ['profile-details', account.CustomerDetailsScreen],
    ['profile-security', account.CustomerSecurityScreen],
    ['profile-privacy', account.CustomerPrivacyScreen],
    ['profile-logout', account.CustomerLogoutScreen],
  ]) {
    render().props.go(route);
    assert.equal(render().type, Component);
    render().props.back();
    assert.equal(render().key, 'profile');
  }
  for (const route of ['settings', 'settings-notifications', 'people', 'tokens']) {
    assert.equal(mod.exports.customerScreens[route], undefined);
  }
  render().props.go('settings-notifications');
  assert.equal(render().key, 'home');
});
