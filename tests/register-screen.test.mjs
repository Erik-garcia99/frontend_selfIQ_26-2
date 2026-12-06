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
  let cursor = 0, disposed = false, lateWrites = 0, dialog = null;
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
    Image: ({ accessibilityLabel, source }) => React.createElement('img', { alt: accessibilityLabel, src: source }),
    Text: ({ children }) => React.createElement('span', null, children),
    Pressable: ({ children, onPress, disabled, accessibilityLabel }) => React.createElement('button',
      { type: 'button', disabled, 'aria-label': accessibilityLabel, onClick: onPress }, children),
    TextInput: ({ onChangeText, accessibilityLabel, value, editable, secureTextEntry, autoComplete }) =>
      React.createElement('input', {
        'aria-label': accessibilityLabel, value, disabled: editable === false,
        type: secureTextEntry ? 'password' : 'text', autoComplete,
        onChange: event => onChangeText?.(event.target.value),
      }),
  };
  const FeedbackDialog = (props) => {
    dialog = props;
    return props.visible ? React.createElement('aside', {
      'data-variant': props.variant, 'data-hint': props.hint, 'data-action': props.actionLabel,
    }, props.title, props.message) : null;
  };
  const service = {
    registerCustomer: async (payload) => {
      calls.push(payload);
      return options.register ? options.register(payload) : { user_id: 'created' };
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
      if (id.endsWith('/components/FeedbackDialog')) return { FeedbackDialog };
      if (id.endsWith('/services/authService')) return service;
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
  const exports = load(resolve(root, 'screens/auth/RegisterScreen.js'));
  function render() {
    cursor = 0;
    const tree = exports.RegisterForm({ go: route => routes.push(route) });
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
    dialog: () => { renderToStaticMarkup(render()); return dialog; },
    unmount() { effects.forEach(effect => effect?.cleanup?.()); disposed = true; },
    lateWrites: () => lateWrites,
  };
}

const labels = ['Nombres', 'Apellidos', 'Correo', 'Contraseña', 'Confirmar contraseña', 'Código de la organización'];
function fill(h, values = {}) {
  const form = {
    Nombres: '  Marcos  ', Apellidos: 'Solís', Correo: ' USUARIO@Ejemplo.COM ',
    Contraseña: 'password123', 'Confirmar contraseña': 'password123',
    'Código de la organización': ' ORG-ABC123 ',
    ...values,
  };
  for (const label of labels) h.field(label).props.onChangeText(form[label]);
}

test('registro usa el mismo lenguaje visual y solo ofrece alta de cliente', () => {
  const h = harness();
  const html = h.html();
  assert.match(html, /<img[^>]*alt="SelfIQ"[^>]*src="login_logo\.png"/);
  assert.match(html, /Crear cuenta de cliente/);
  for (const label of labels) assert.ok(h.field(label), `Falta ${label}`);
  assert.equal(h.field('Correo').props.autoComplete, 'email');
  assert.equal(h.field('Contraseña').props.autoComplete, 'new-password');
  assert.equal(h.field('Contraseña').props.secureTextEntry, true);
  assert.ok(h.action('Crear cuenta de cliente'));
  assert.ok(h.action('Iniciar sesión'));
  assert.ok(h.action('Mostrar contraseña'));
  assert.ok(h.action('Mostrar confirmación'));
  assert.doesNotMatch(html, /Empleado|Token de sucursal|registration_token|pendiente de aprobación/);
});

test('valida los seis campos antes de registrar y normaliza lo que envía', async () => {
  const h = harness();
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.equal(h.calls.length, 0);
  assert.match(h.html(), /Completa nombres, apellidos y un correo válido/);
  fill(h, { Correo: 'sin-arroba' });
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.equal(h.calls.length, 0);
  fill(h, { 'Código de la organización': '' });
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.match(h.html(), /Completa el código de organización que te dio la tienda/);
  fill(h, { Contraseña: 'corta', 'Confirmar contraseña': 'corta' });
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.match(h.html(), /al menos 8 caracteres/);
  fill(h, { 'Confirmar contraseña': 'otra-password' });
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.match(h.html(), /Las contraseñas no coinciden/);
  fill(h);
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.deepEqual(h.calls, [{
    first_name: 'Marcos', last_name: 'Solís', email: 'usuario@ejemplo.com',
    password: 'password123', organization_code: 'ORG-ABC123',
  }]);
});

test('bloquea doble toque, campos y enlace mientras crea la cuenta', async () => {
  const pending = deferred();
  const h = harness({ register: () => pending.promise });
  fill(h);
  const first = h.action('Crear cuenta de cliente').props.onPress();
  const second = h.action('Crear cuenta de cliente').props.onPress();
  assert.equal(h.calls.length, 1);
  assert.equal(h.action('Crear cuenta de cliente').props.disabled, true);
  assert.equal(h.field('Correo').props.editable, false);
  assert.equal(h.action('Mostrar contraseña').props.disabled, true);
  assert.match(h.html(), /Creando cuenta…/);
  h.action('Iniciar sesión').props.onPress();
  assert.deepEqual(h.routes, []);
  pending.resolve({ user_id: 'created' });
  await Promise.all([first, second]);
  assert.equal(h.action('Crear cuenta de cliente').props.disabled, false);
});

test('un rechazo visible conserva el borrador y no finge cuenta creada', async () => {
  const h = harness({ register: async () => { throw Object.assign(new Error('El correo ya está registrado'), { status: 409 }); } });
  fill(h);
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.equal(h.dialog().variant, 'error');
  assert.match(h.dialog().message, /El correo ya está registrado/);
  assert.doesNotMatch(h.dialog().hint, /409|HTTP|status/);
  assert.equal(h.field('Correo').props.value, ' USUARIO@Ejemplo.COM ');
  assert.deepEqual(h.routes, []);
  h.dialog().onClose();
  h.render();
  assert.equal(h.dialog().visible, false);
});

test('la confirmación llega después de la respuesta real y vuelve a iniciar sesión', async () => {
  const h = harness();
  fill(h);
  await h.action('Crear cuenta de cliente').props.onPress();
  assert.equal(h.dialog().variant, 'success');
  assert.match(h.dialog().title, /Cuenta creada/);
  for (const label of labels) assert.equal(h.field(label).props.value, '');
  assert.deepEqual(h.routes, []);
  h.dialog().onClose();
  assert.deepEqual(h.routes, ['login']);
});

test('mostrar contraseña y confirmación son acciones independientes', () => {
  const h = harness();
  h.field('Contraseña').props.onChangeText('secreto123');
  h.field('Confirmar contraseña').props.onChangeText('secreto123');
  h.action('Mostrar contraseña').props.onPress();
  assert.equal(h.field('Contraseña').props.secureTextEntry, false);
  assert.equal(h.field('Confirmar contraseña').props.secureTextEntry, true);
  h.action('Mostrar confirmación').props.onPress();
  assert.equal(h.field('Confirmar contraseña').props.secureTextEntry, false);
  h.action('Ocultar contraseña').props.onPress();
  assert.equal(h.field('Contraseña').props.secureTextEntry, true);
});

test('una respuesta tardía no actualiza la pantalla después de salir', async () => {
  const pending = deferred();
  const h = harness({ register: () => pending.promise });
  fill(h);
  const done = h.action('Crear cuenta de cliente').props.onPress();
  h.unmount();
  pending.resolve({ user_id: 'created' });
  await done;
  assert.equal(h.lateWrites(), 0);
});
