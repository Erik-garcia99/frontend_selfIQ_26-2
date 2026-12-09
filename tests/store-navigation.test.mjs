import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { STAFF_TABS, staffBackLabel, storeReturnRoute } from '../src/utils/staffNavigation.js';
import { canOpenStaffRoute } from '../src/utils/staffAccess.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));

function harness(role = 'owner') {
  const user = { role }, cache = new Map(), destinations = [], drafts = [];
  let seen = 0;
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename);
    cache.set(filename, mod);
    mod.filename = filename;
    mod.paths = Module._nodeModulePaths(dirname(filename));
    mod.require = id => {
      if (id === 'react-native') return require('react-native-web');
      if (id === 'react-native-svg') return { __esModule: true, default: 'svg', Path: 'path' };
      if (!id.startsWith('.')) return require(id);
      let path = resolve(dirname(filename), id);
      if (!extname(path)) path += '.js';
      if (path.endsWith('/context/AuthContext.js')) return { useAuth: () => ({ user }) };
      if (path.endsWith('/context/DeviceContext.js')) return { useDevices: () => ({
        branchId: 'shop', branches: [{ id: 'shop', name: 'Tienda Centro' }],
        setDraft: draft => drafts.push(draft),
      }) };
      if (path.endsWith('/components/safeArea.js')) return { useSafeInsets: () => ({ bottom: 0 }) };
      if (path.endsWith('/utils/useAlertBadge.js')) return {
        useAlertBadge: () => ({ count: 3, markSeen: () => { seen += 1; } }),
      };
      if (/\.(png|jpg|jpeg)$/.test(path)) return { uri: 'asset.png', width: 24, height: 24 };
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
  const panel = load(resolve(root, 'screens/PanelScreen.js'));
  const { AccountRow } = load(resolve(root, 'components/account.js'));
  const layout = load(resolve(root, 'components/layout.js'));
  const { Nav } = load(resolve(root, 'components/ui.js'));
  const go = destination => destinations.push(destination);
  return {
    user, panel, AccountRow, layout, Nav, go, destinations, drafts,
    get seen() { return seen; },
    view() {
      const page = panel.default({ go });
      return panel.StoreView(page.props);
    },
    html() { return renderToStaticMarkup(React.createElement(panel.default, { go })); },
  };
}

function visit(tree, callback) {
  if (!React.isValidElement(tree)) return;
  callback(tree);
  React.Children.forEach(tree.props.children, child => visit(child, callback));
}

const common = ['shelves', 'map-published', 'test-product-light'];
const manager = [...common, 'shelf-states', 'products', 'promotions', 'devices', 'map-draft', 'branch-edit', 'people', 'tokens', 'logs'];
const expected = {
  owner: [...manager, 'branch'], sudo: [...manager, 'branch'],
  manager, gerencia: manager,
  rh: [...common, 'shelf-states', 'products', 'devices', 'people', 'tokens', 'logs'],
  employee: common, staff: common,
};

for (const [role, routes] of Object.entries(expected)) {
  test(`Tienda conserva exactamente las funciones correspondientes a ${role}`, () => {
    const screen = harness(role);
    visit(screen.view(), element => {
      if (element.type === screen.panel.StoreTile || element.type === screen.AccountRow) element.props.onPress();
    });
    assert.deepEqual([...screen.destinations].sort(), [...routes].sort());
    assert.equal(new Set(screen.destinations).size, routes.length);
    for (const destination of screen.destinations) {
      assert.equal(canOpenStaffRoute(destination, screen.user), true, destination);
    }
  });
}

test('Tienda conserva el contexto de vuelta de la guía luminosa', () => {
  const screen = harness();
  screen.panel.default({ go: screen.go }).props.onGuide();
  assert.deepEqual(screen.drafts, [{ controlBack: 'panel' }]);
  assert.deepEqual(screen.destinations, ['test-product-light']);
});

test('la tienda muestra grupos claros sin textos técnicos ni estados inventados', () => {
  const html = harness().html();
  for (const label of ['Tienda', 'En el día a día', 'Organizar la tienda', 'Administración',
    'Productos', 'Promociones', 'Equipos', 'Editar mapa', 'Información de la tienda', 'Personas',
    'Claves de registro', 'Historial de cambios', 'Agregar tienda']) {
    assert.ok(html.includes(label), label);
  }
  assert.equal(html.includes('Aprobar cuentas'), false, 'La aprobación ya no duplica su acceso en Tienda');
  for (const label of ['Control de LED', 'ON / OFF', 'Tokens', 'Sin herramientas administrativas', 'Próximamente']) {
    assert.equal(html.includes(label), false, label);
  }
});

test('una persona sin administración sigue teniendo acceso a su operación permitida', () => {
  const html = harness('employee').html();
  for (const label of ['Estantes', 'Ver mapa', 'Guía con luz']) assert.ok(html.includes(label));
  assert.equal(html.includes('Administración'), false);
  assert.equal(html.includes('Organizar la tienda'), false);
});

test('una sola barra del personal conserva rutas, contador y selección con las nuevas etiquetas', () => {
  assert.deepEqual(STAFF_TABS, [['home', 'Inicio'], ['panel', 'Tienda'], ['alerts', 'Alertas'], ['settings', 'Cuenta']]);
  const screen = harness();
  const wrapper = screen.Nav({ go: screen.go, active: 'panel', appearance: 'home' });
  assert.equal(wrapper.type, screen.layout.BottomNav);
  const tree = screen.layout.BottomNav(wrapper.props);
  const buttons = React.Children.toArray(tree.props.children);
  assert.equal(buttons[1].props.accessibilityState.selected, true);
  assert.equal(buttons[2].props.accessibilityLabel, 'Alertas, 3 nuevas');
  buttons.forEach(button => button.props.onPress());
  assert.deepEqual(screen.destinations, ['home', 'panel', 'alerts', 'settings']);
  assert.equal(screen.seen, 1);
});

test('B1 sustituye solo Compras por Favoritos en la barra del cliente', () => {
  const screen = harness();
  const routes = [];
  const client = screen.layout.ClientBottomNav({ go: route => routes.push(route), active: 'home' });
  React.Children.toArray(client.props.children).forEach(button => button.props.onPress());
  assert.deepEqual(routes, ['home', 'search', 'map', 'favorites', 'profile']);
});

test('la ocupación por cámara tiene un nombre explícito y conserva su ruta', () => {
  const screen = harness();
  assert.ok(screen.html().includes('Ocupación por cámara'));
  assert.equal(screen.html().includes('Estado de repisas'), false);
  const source = [
    readFileSync(resolve(root, 'screens/shelf/ShelfStatesScreen.js'), 'utf8'),
    readFileSync(resolve(root, 'screens/shelf/ShelfStatesUI.js'), 'utf8'),
  ].join('\n');
  assert.ok(source.includes('Ocupación por cámara'));
  assert.ok(source.includes('Espacio ocupado en las zonas observadas por tus cámaras.'));
  assert.ok(source.includes('No es inventario ni conteo de productos.'));
  visit(screen.view(), element => {
    if (element.type === screen.panel.StoreTile && element.props.title === 'Ocupación por cámara') element.props.onPress();
  });
  assert.deepEqual(screen.destinations, ['shelf-states']);
});

test('las etiquetas para volver se actualizan sin cambiar rutas ni textos ajenos', () => {
  assert.equal(staffBackLabel('Panel'), 'Tienda');
  assert.equal(staffBackLabel('Ajustes'), 'Cuenta');
  assert.equal(staffBackLabel('Inicio'), 'Inicio');
  assert.equal(staffBackLabel(undefined), undefined);
  assert.equal(storeReturnRoute({ back: 'home' }), 'home');
  assert.equal(storeReturnRoute(undefined), 'panel');
  assert.equal(storeReturnRoute({ back: 'unknown' }), 'panel');
});
