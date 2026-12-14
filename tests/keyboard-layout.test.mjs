// Verifica la composición y las políticas de teclado. No simula el teclado
// nativo: la oclusión y el desplazamiento táctil requieren revisión en teléfono.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync, parseSync } = expoRequire('@babel/core');
const source = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const syntax = name => parseSync(source(name), {
  filename: name, babelrc: false, configFile: false, parserOpts: { plugins: ['jsx'] },
});

function nodes(ast, predicate) {
  const found = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (predicate(node)) found.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object') visit(value);
    }
  }
  visit(ast);
  return found;
}
const elements = (ast, tag) => nodes(ast, node => node.type === 'JSXElement' && node.openingElement.name.name === tag);
const attr = (element, name) => element.openingElement.attributes.find(a => a.name?.name === name)?.value;

function rootFor(platform) {
  const filename = fileURLToPath(new URL('../App.js', import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename; mod.paths = Module._nodeModulePaths(dirname(filename));
  const native = { KeyboardAvoidingView: 'KeyboardAvoidingView', View: 'View', Platform: { OS: platform } };
  const mocks = {
    'react-native': native,
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'react-native-safe-area-context': {
      SafeAreaProvider: 'SafeAreaProvider', SafeAreaView: 'SafeAreaView',
      initialWindowMetrics: {}, useSafeAreaInsets: () => ({ top: 24, bottom: 20 }),
    },
    './src/components/safeArea': { SafeInsetsContext: { Provider: 'InsetsProvider' } },
    './src/context/AuthContext': { AuthProvider: 'AuthProvider' },
    './src/app/AppNavigator': { AppNavigator: 'AppNavigator' },
    './src/services/deviceService': { configureDeviceAdapter: () => {} },
    './src/services/deviceAdapter': { deviceAdapter: {} },
    './src/theme/colors': { colors: { bg: '#F4F8FB' } },
  };
  mod.require = id => id in mocks ? mocks[id] : require(id);
  mod._compile(transformSync(source('App.js'), {
    filename, babelrc: false, configFile: false,
    plugins: [[expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], expoRequire.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code, filename);
  const app = mod.exports.default();
  const shell = app.props.children;
  return shell.type(shell.props).props.children;
}

for (const platform of ['android', 'ios']) {
  test(`todas las rutas tienen espacio para teclado en ${platform}, fuera del área segura y sin offset de header inventado`, () => {
    const root = rootFor(platform);
    assert.equal(root.type, 'KeyboardAvoidingView');
    assert.equal(root.props.behavior, 'padding');
    assert.equal(root.props.style.flex, 1);
    assert.equal(root.props.keyboardVerticalOffset, undefined);
    const safe = root.props.children;
    assert.equal(safe.type, 'SafeAreaView');
    assert.equal(safe.props.style.flex, 1);
    assert.deepEqual(safe.props.edges, ['top', 'bottom', 'left', 'right']);
    const content = React.Children.toArray(safe.props.children).find(child => child.type === 'View');
    assert.equal(content.props.style.flex, 1);
    assert.equal(content.props.children.type, 'AuthProvider');
    assert.equal(content.props.children.props.children.type, 'AppNavigator');
  });
}

test('Inicio de sesión y Registro permiten desplazar con teclado abierto y tocar los controles', () => {
  for (const name of ['LoginScreen', 'RegisterScreen']) {
    const ast = syntax(`src/screens/auth/${name}.js`);
    const scroll = elements(ast, 'ScrollView')[0];
    assert.equal(attr(scroll, 'keyboardShouldPersistTaps').value, 'handled');
    assert.equal(attr(scroll, 'keyboardDismissMode').value, 'none');
    assert.equal(attr(scroll, 'scrollEnabled'), undefined, 'No bloquear el desplazamiento');
    assert.match(source('src/theme/auth.js'), /scroll:\s*\{\s*flex:\s*1\s*\}/);
    assert.ok(elements(ast, 'TextInput').some(input => attr(input, 'secureTextEntry')), 'Conservar la protección de contraseña');
  }
});

test('Cuenta, Alertas y Agregar equipo no duplican la compensación global del teclado', () => {
  for (const file of ['src/components/account.js', 'src/screens/alerts/LiveAlertsScreen.js', 'src/screens/devices/DeviceRegistrationUI.js']) {
    const ast = syntax(file);
    assert.equal(elements(ast, 'KeyboardAvoidingView').length, 0, file);
    assert.ok(elements(ast, 'ScrollView').length > 0, file);
  }
  const scroll = elements(syntax('src/screens/devices/DeviceRegistrationUI.js'), 'ScrollView')[0];
  assert.equal(attr(scroll, 'style').expression.property.name, 'scroll', 'Mantener altura acotada para desplazar');
});

test('paneles de Productos, Estantes y Cámara compensan su propia ventana nativa en ambos sistemas', () => {
  for (const file of ['src/screens/devices/ProductsUI.js', 'src/screens/devices/ShelvesScreen.js', 'src/screens/devices/CameraUI.js']) {
    const modal = elements(syntax(file), 'Modal')[0];
    const keyboard = elements(modal, 'KeyboardAvoidingView')[0];
    assert.ok(keyboard, file);
    assert.equal(attr(keyboard, 'behavior').value, 'padding', file);
    assert.equal(attr(keyboard, 'keyboardVerticalOffset').expression.property.name, 'top', file);
    const scroll = elements(keyboard, 'ScrollView')[0];
    assert.equal(attr(scroll, 'keyboardShouldPersistTaps').value, 'handled', file);
    assert.equal(attr(scroll, 'keyboardDismissMode').value, 'none', file);
  }
});

test('formulario de Personas y búsqueda de estantes en mapa tienen ajuste independiente del teclado', () => {
  for (const file of ['src/screens/admin/PeopleScreen.js', 'src/components/maps/MapAssociations.js']) {
    const modal = elements(syntax(file), 'Modal')[0];
    const keyboard = elements(modal, 'KeyboardAvoidingView')[0];
    assert.ok(keyboard, file);
    assert.equal(attr(keyboard, 'behavior').value, 'padding', file);
    assert.equal(attr(keyboard, 'keyboardVerticalOffset').expression.property.name, 'top', file);
    assert.ok(elements(keyboard, 'ScrollView').length > 0);
  }
});

test('no combinar ajuste de teclado con pan de ventana ni dependencias nuevas', () => {
  const config = JSON.parse(source('app.json'));
  assert.notEqual(config.expo.android.softwareKeyboardLayoutMode, 'pan');
  const dependencies = JSON.parse(source('package.json')).dependencies;
  assert.equal(dependencies['react-native-keyboard-controller'], undefined);
});
