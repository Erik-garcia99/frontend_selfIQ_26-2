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
const sourceCache = new Map();
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness(options = {}) {
  const slots = [], effects = [], queued = [], modules = new Map();
  const calls = [], routes = [];
  let cursor = 0, disposed = false, lateWrites = 0;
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
  const wrap = ({ children }) => React.createElement('div', null, children);
  const reactNative = {
    StyleSheet: { create: value => value, hairlineWidth: 1 },
    View: wrap,
    ScrollView: wrap,
    Image: ({ accessibilityLabel, source, resizeMode }) => React.createElement('img',
      { alt: accessibilityLabel, src: source, 'data-resize': resizeMode }),
    Text: ({ children }) => React.createElement('span', null, children),
    Pressable: ({ children, onPress, disabled, accessibilityLabel }) => React.createElement('button',
      { type: 'button', disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
    TextInput: ({ children, onChangeText, accessibilityLabel, value, editable, secureTextEntry, autoComplete }) =>
      React.createElement('input', {
        'aria-label': accessibilityLabel, value, disabled: editable === false,
        type: secureTextEntry ? 'password' : 'text', autoComplete,
        onChange: event => onChangeText?.(event.target.value),
      }, children),
  };
  const auth = {
    signIn: async (email, password) => {
      calls.push([email, password]);
      return options.signIn ? options.signIn(email, password) : { access_token: 'ok' };
    },
  };
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const mod = new Module(filename);
    modules.set(filename, mod);
    mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react') return { ...React, ...hooks };
      if (id === 'react-native') return reactNative;
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => auth };
      if (id.endsWith('/theme/assets')) return { loginLogo: 'login_logo.png' };
      if (id.endsWith('/components/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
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
  const exports = load(resolve(root, 'screens/auth/LoginScreen.js'));
  function render() {
    cursor = 0;
    const tree = exports.LoginForm({ go: route => routes.push(route) });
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
    const node = find(node => node.props.onPress && node.props.accessibilityLabel === label);
    assert.ok(node, `Falta acción ${label}`);
    return node;
  }
  function field(label) {
    const node = find(node => node.props.accessibilityLabel === label && node.props.onChangeText);
    assert.ok(node, `Falta campo ${label}`);
    return node;
  }
  return {
    calls, routes, render, action, field, find,
    html: () => renderToStaticMarkup(render()),
    unmount() { effects.forEach(effect => effect?.cleanup?.()); disposed = true; },
    lateWrites: () => lateWrites,
  };
}

function fill(h, email = 'usuario@ejemplo.com', password = 'password123') {
  h.field('Correo').props.onChangeText(email);
  h.field('Contraseña').props.onChangeText(password);
}

test('inicio de sesión usa el lenguaje visual nuevo y conserva los tres accesos', () => {
  const h = harness();
  const html = h.html();
  assert.match(html, /<img[^>]*alt="SelfIQ"[^>]*src="login_logo\.png"/);
  assert.match(html, /Bienvenido/);
  assert.match(html, /Entra con tu correo y contraseña para ver tu tienda/);
  assert.equal(h.field('Correo').props.autoComplete, 'username');
  assert.equal(h.field('Correo').props.keyboardType, 'email-address');
  assert.equal(h.field('Contraseña').props.autoComplete, 'current-password');
  assert.equal(h.field('Contraseña').props.secureTextEntry, true);
  assert.ok(h.action('Iniciar sesión'));
  assert.ok(h.action('¿Olvidaste tu contraseña?'));
  assert.ok(h.action('Registrarse'));
  assert.ok(h.action('Mostrar contraseña'));
  assert.doesNotMatch(html, /No\. de empleado|token|MQTT|próximamente/i);
});

test('valida antes de consultar y normaliza el correo solo al entrar', async () => {
  const h = harness();
  h.action('Iniciar sesión').props.onPress();
  assert.equal(h.calls.length, 0);
  assert.match(h.html(), /Escribe tu correo y contraseña/);
  fill(h, 'sin-arroba', 'password123');
  assert.doesNotMatch(h.html(), /Escribe tu correo y contraseña/);
  await h.action('Iniciar sesión').props.onPress();
  assert.equal(h.calls.length, 0);
  fill(h, ' USUARIO@Ejemplo.COM ', 'password123');
  await h.action('Iniciar sesión').props.onPress();
  assert.deepEqual(h.calls, [['usuario@ejemplo.com', 'password123']]);
});

test('bloquea doble toque, campos y enlaces mientras entra', async () => {
  const pending = deferred();
  const h = harness({ signIn: () => pending.promise });
  fill(h);
  const first = h.action('Iniciar sesión').props.onPress();
  const second = h.action('Iniciar sesión').props.onPress();
  assert.equal(h.calls.length, 1);
  assert.equal(h.action('Iniciar sesión').props.disabled, true);
  assert.equal(h.field('Correo').props.editable, false);
  assert.equal(h.field('Contraseña').props.editable, false);
  assert.match(h.html(), /Entrando…/);
  h.action('¿Olvidaste tu contraseña?').props.onPress();
  h.action('Registrarse').props.onPress();
  assert.deepEqual(h.routes, []);
  pending.resolve({ access_token: 'ok' });
  await Promise.all([first, second]);
  assert.equal(h.action('Iniciar sesión').props.disabled, false);
});

test('muestra el mensaje de acceso sin códigos internos y lo limpia al corregir', async () => {
  const h = harness({ signIn: async () => { throw new Error('Correo o contraseña incorrectos'); } });
  fill(h);
  await h.action('Iniciar sesión').props.onPress();
  const html = h.html();
  assert.match(html, /Correo o contraseña incorrectos/);
  assert.doesNotMatch(html, /HTTP|status|500|400|undefined/);
  assert.ok(h.find(node => node.props.accessibilityRole === 'alert'));
  h.field('Correo').props.onChangeText('otro@correo.com');
  assert.doesNotMatch(h.html(), /Correo o contraseña incorrectos/);
});

test('mostrar contraseña es accesible y no pierde lo escrito', () => {
  const h = harness();
  h.field('Contraseña').props.onChangeText('secreto123');
  assert.equal(h.field('Contraseña').props.secureTextEntry, true);
  h.action('Mostrar contraseña').props.onPress();
  assert.equal(h.field('Contraseña').props.secureTextEntry, false);
  assert.equal(h.field('Contraseña').props.value, 'secreto123');
  h.action('Ocultar contraseña').props.onPress();
  assert.equal(h.field('Contraseña').props.secureTextEntry, true);
});

test('los enlaces de recuperación y registro conservan sus rutas', () => {
  const h = harness();
  h.action('¿Olvidaste tu contraseña?').props.onPress();
  h.action('Registrarse').props.onPress();
  assert.deepEqual(h.routes, ['recovery', 'register']);
});

test('una respuesta tardía no actualiza la pantalla después de salir', async () => {
  const pending = deferred();
  const h = harness({ signIn: () => pending.promise });
  fill(h);
  const done = h.action('Iniciar sesión').props.onPress();
  h.unmount();
  pending.resolve({ access_token: 'ok' });
  await done;
  assert.equal(h.lateWrites(), 0);
});
