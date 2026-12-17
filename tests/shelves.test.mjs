import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { storeReturnRoute } from '../src/utils/staffNavigation.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');

const data = {
  listShelves: [{
    id: 's1', name: 'Repisa A', location: 'Pasillo 1',
    productCount: 1, lightCount: 1, cameraName: null, cameraNodeId: null,
  }],
  listShelfProducts: [{ id: 'p1', sku: 'SKU-1', name: 'Leche' }],
  listProducts: [{ id: 'p2', sku: 'SKU-2', name: 'Pan' }],
  listDevices: [
    { id: 'cam1', name: 'Cámara 1', type: 'camera' },
    { id: 'g1', name: 'Guía 1', type: 'guide', location: 'Pasillo 2' },
  ],
  listLightChannels: [{ id: 0, label: 'Canal 1', available: true, declared: true }],
  getGuide: { lights: [] },
  readShelf: {
    id: 's1', name: 'Repisa A', location: 'Pasillo 1', cameraNodeId: null, cameraName: null,
    products: [{ id: 'p1', sku: 'SKU-1', name: 'Leche' }],
    lights: [{
      id: 'l1', name: 'Luz 1', channel: 0, nodeId: 'n1',
      products: [{ id: 'p1', name: 'Leche', sku: 'SKU-1' }],
    }],
  },
};
let role = 'owner';
let branchId = 'shop-a';
let listState = {};
let reloads = 0;
let hooks = null;
let mutateAction = async () => ({ id: 'ok' });
const wrap = ({ children }) => React.createElement('div', null, children);
const ui = {
  Shell: ({ title, children, back }) => React.createElement('main', { 'data-return': back }, title, children),
  Copy: wrap, SectionLabel: wrap, FieldCard: wrap,
  Info: ({ title, children }) => React.createElement('section', null, title, children),
  Primary: ({ children, disabled }) => React.createElement('button', { disabled }, children),
  NavRow: ({ label }) => React.createElement('div', null, label),
  ErrorNotice: ({ message }) => message,
  LoadState: ({ state, children }) => state.error || (state.loading ? 'Cargando…' : children),
  useDevices: () => ({ branchId, mutate: (...args) => mutateAction(...args) }),
  useData: operation => ({
    loading: false, error: '', data: data[operation], reload: () => { reloads += 1; },
    ...(operation === 'listShelves' ? listState : {}),
  }),
};

function load(name, all = false) {
  const filename = fileURLToPath(new URL(`../src/screens/devices/${name}.js`, import.meta.url));
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(dirname(filename));
  mod.require = id => {
    if (id === './DeviceUI') return ui;
    if (id === './ShelvesUI') return load('ShelvesUI', true);
    if (id === './EquipmentMovePanel') return { __esModule: true, default: function EquipmentMovePanel() { return null; } };
    if (id === '../../theme/shelves') return load('../../theme/shelves', true);
    if (id === './home') return load('../../theme/home', true);
    if (id === '../../components/layout') return { BottomNav: () => React.createElement('nav', null, 'Inicio · Tienda · Alertas · Cuenta') };
    if (id === '../../components/account') return { AccountIcon: () => null };
    if (id === '../../components/DetailsIcon') return { __esModule: true, default: () => React.createElement('svg', { 'data-details': true }) };
    if (id === '../../components/BranchSwitcher') return { __esModule: true, default: () => React.createElement('button', null, 'Cambiar tienda') };
    if (id === '../../components/safeArea') return { useSafeInsets: () => ({ bottom: 0 }) };
    if (id === './RoiOccupancyPanel') return () => null;
    if (id === '../../services/deviceAdapter') return { deviceAdapter: {} };
    if (id === '../../utils/useRoiOccupancy.js') return { useRoiOccupancy: () => ({ label: '', now: 0 }) };
    if (id === '../../utils/roiOccupancy.js') return { roiOccupancyPresentation: () => ({ label: '' }) };
    if (id === '../../components/CameraReadingNotice') return { __esModule: true, default: () => null };
    if (id === '../../components/CameraSnapshot') return { __esModule: true, default: () => null };
    if (id === '../../utils/useCameraConnection') return { useCameraConnection: () => ({ online: null }) };
    if (id === 'react') return hooks ? { ...React, ...hooks } : React;
    if (id === 'react-native') return rn;
    if (id === '../../utils/errorMessages') return { describeError: error => ({ message: error.message }) };
    if (id === '../../context/AuthContext') return { useAuth: () => ({ user: { role }, accessToken: 'test' }) };
    if (id === '../../utils/validation') return { canManage: user => user.role === 'owner' };
    if (id === '../../utils/staffNavigation') return { storeReturnRoute };
    if (id === '../../theme/colors') return { colors: { field: '#fff', border: '#ddd', navy: '#001D39', muted: '#587991', text: '#0A4174', blue: '#7BBDE8' } };
    return require(id);
  };
  const { code } = transformSync(readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false,
    plugins: [
      [expoRequire.resolve('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }],
      expoRequire.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  });
  mod._compile(code, filename);
  return all ? mod.exports : mod.exports.default;
}

const domProps = props => Object.fromEntries(
  Object.entries(props).filter(([key]) => !key.startsWith('accessibility')),
);
const rn = {
  StyleSheet: { create: styles => styles },
  KeyboardAvoidingView: ({ children }) => React.createElement('div', null, children),
  ActivityIndicator: () => null,
  Image: () => null,
  ScrollView: ({ children }) => React.createElement('main', null, children),
  Modal: ({ children, visible }) => visible ? React.createElement('div', null, children) : null,
  Pressable: ({ children, style, ...props }) => React.createElement('div', {
    ...domProps(props), style: typeof style === 'function' ? style({ pressed: false }) : style,
  }, typeof children === 'function' ? children({ pressed: false }) : children),
  Text: ({ children, ...props }) => React.createElement('span', domProps(props), children),
  View: ({ children, ...props }) => React.createElement('div', domProps(props), children),
};

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('el adapter expone el CRUD de repisas y la asociación de productos', () => {
  const adapter = source('../src/services/deviceAdapter.js');
  for (const name of ['createBranchShelf', 'readShelf', 'deleteShelf', 'addShelfProduct', 'removeShelfProduct']) {
    assert.ok(adapter.includes(`async ${name}(`), `Falta ${name} en el adapter`);
  }
  assert.equal(adapter.includes('physicalConfigured'), false, 'El catálogo ya no expone medidas del producto');
});

test('la ruta shelves está cableada y el Panel ofrece el mosaico', () => {
  const navigator = source('../src/app/AppNavigator.js');
  assert.ok(navigator.includes('shelves: Shelves'));
  assert.ok(navigator.includes("'products', 'shelves'"));
  const panel = source('../src/screens/PanelScreen.js');
  assert.ok(panel.includes("go('shelves')"));
});

test('Estantes tiene alta, actualización y ayuda opcional sin repetir instrucciones en la lista', () => {
  const Shelves = load('ShelvesScreen');
  const markup = renderToStaticMarkup(React.createElement(Shelves, { go: () => {} }));
  assert.ok(markup.includes('Agregar estante'));
  assert.ok(markup.includes('Repisa A'));
  assert.ok(markup.includes('Cómo preparar un estante'));
  assert.ok(markup.includes('Actualizar'));
  assert.ok(markup.includes('Cambiar tienda'));
  assert.ok(!markup.includes('Crea los productos en Productos'), 'La ayuda no está abierta al entrar');
  assert.ok(!markup.includes('Toca la repisa para elegir sus productos'));
  const screen = source('../src/screens/devices/ShelvesScreen.js');
  assert.equal(screen.includes('physicalConfigured'), false, 'El detalle no exige medidas del producto');
  assert.ok(!screen.includes('Antes de instalar hardware'), 'Sin tecnicismos en el aviso');
  assert.ok(!screen.includes('sin orientación ni medidas'));
});

test('el hub expande productos, luces y cámara sin pantalla de detalle', () => {
  const Shelves = load('ShelvesScreen');
  const markup = renderToStaticMarkup(React.createElement(Shelves, { go: () => {}, params: { shelfId: 's1' } }));
  assert.ok(markup.includes('1 producto'));
  assert.ok(markup.includes('1 luz'));
  assert.ok(markup.includes('Sin cámara'));
  assert.ok(markup.includes('Productos del estante'));
  assert.ok(markup.includes('Cambios en este estante'));
  assert.equal(markup.includes('Agregar productos'), false, 'Los cambios están plegados al consultar');
  const code = source('../src/screens/devices/ShelvesScreen.js');
  assert.ok(code.includes('listShelfProductAssignments'), 'El catálogo consulta dónde está cada producto');
  assert.ok(code.includes('todos están en algún estante'), 'Un producto ya colocado no se ofrece de nuevo');
  assert.ok(code.includes('Un producto solo puede estar en un estante'));
  assert.ok(markup.includes('Leche'));
  assert.ok(markup.includes('Luz 1'));
  assert.ok(markup.includes('Cámaras'));
  assert.equal(markup.includes('Vincular cámara a este estante'), false);
  assert.equal(markup.includes('Editar nombre y ubicación'), false);
  assert.ok(!markup.includes('Seleccionar estante'), 'El hub no vuelve a pedir estante');
  const screen = source('../src/screens/devices/ShelvesScreen.js');
  assert.ok(screen.includes('withLight: !!light'), 'Quitar con LED requiere confirmación explícita');
  assert.ok(screen.includes('Inactivo'), 'Los productos inactivos se muestran, no se ocultan');
});

test('productos y luces son filas simples; las acciones aparecen al tocar', () => {
  const Shelves = load('ShelvesScreen');
  const markup = renderToStaticMarkup(React.createElement(Shelves, { go: () => {}, params: { shelfId: 's1' } }));
  assert.ok(markup.includes('Activo'), 'Dato corto del producto en la fila');
  assert.ok(markup.includes('Leche'), 'Dato corto de la luz en la fila');
  assert.ok(!markup.includes('Encender 10 s'), 'La prueba de luz no está en la fila');
  assert.ok(!markup.includes('Cambiar nombre'), 'La edición no está en la fila');
  assert.ok(!markup.includes('Quitar de la repisa'), 'La baja no está en la fila');
  const screen = source('../src/screens/devices/ShelvesScreen.js');
  assert.ok(screen.includes("setSheet({ type: 'product'"));
  assert.ok(screen.includes("setSheet({ type: 'light'"));
  assert.ok(screen.includes("view: 'products'"));
  assert.ok(screen.includes("view: 'name'"));
  assert.ok(screen.includes('<Modal'), 'Las acciones viven en un panel emergente');
});

test('Estantes lista solo nombres de cámaras; el detalle abre en panel', () => {
  const Shelves = load('ShelvesScreen');
  const markup = renderToStaticMarkup(React.createElement(Shelves, { go: () => {}, params: { shelfId: 's1' } }));
  assert.ok(markup.includes('Cámara 1'), 'La lista muestra el nombre de la cámara');
  assert.ok(!markup.includes('Ocupación visual por zona'), 'Sin texto basura en la lista');
  const screen = source('../src/screens/devices/ShelvesScreen.js');
  assert.ok(screen.includes('CameraList'), 'Lista de cámaras de la sucursal');
  assert.ok(screen.includes('<Sheet visible={!!selected}'), 'El detalle se abre al tocar');
  assert.ok(screen.includes('CameraQuickView'));
  assert.ok(screen.includes('requestSnapshot('), 'La foto se pide automáticamente al entrar');
  assert.ok(screen.includes('RoiSummary'), 'Resumen propio, sin tocar el panel existente');
  assert.ok(!screen.includes('RoiOccupancyPanel'), 'No usa el panel completo');
  assert.ok(screen.includes("go('camera-detail')"), 'El botón abre la cámara completa ya existente');
  assert.ok(screen.includes('Ver cámara completa'));
  assert.ok(!screen.includes('Ver zonas (ROI)'));
});

test('cada cámara se muestra solo en su estante y las disponibles no se operan', () => {
  const previousShelves = data.listShelves;
  const previousDevices = data.listDevices;
  data.listShelves = [
    { id: 's1', name: 'Repisa A', cameraNodeId: 'cam1', cameraName: 'Cámara 1' },
    { id: 's2', name: 'Repisa B', cameraNodeId: null, cameraName: null },
  ];
  data.listDevices = [
    { id: 'cam1', name: 'Cámara 1', type: 'camera' },
    { id: 'cam2', name: 'Cámara 2', type: 'camera' },
  ];
  try {
    const { CameraList } = load('ShelvesScreen', true);
    const render = shelfId => renderToStaticMarkup(React.createElement(CameraList, {
      branchId: 'shop-a', accessToken: 'test', go: () => {}, shelfId,
    }));
    const first = render('s1');
    assert.ok(first.includes('Cámara 1'));
    assert.ok(first.includes('Asociada a este estante'));
    assert.ok(first.includes('Cámara 2'));
    assert.ok(first.includes('Disponible · sin estante asociado'));
    const second = render('s2');
    assert.equal(second.includes('Cámara 1'), false, 'La cámara de otro estante no se repite');
    assert.ok(second.includes('Cámara 2'), 'Las cámaras libres siguen visibles');
  } finally { data.listShelves = previousShelves; data.listDevices = previousDevices; }
});

test('La cámara ya no exige medidas del producto y permite ligar una repisa existente', () => {
  const zones = source('../src/screens/devices/ShelfZonesScreen.js');
  assert.ok(zones.includes('linkShelf(item.id)'));
  assert.equal(zones.includes('Configura los productos antes de calibrar'), false);
  assert.equal(zones.includes('missingPhysical'), false);
  assert.ok(!zones.includes("name: 'Repisa principal'"), 'Ya no se crea una repisa vacía al vuelo');
});

test('Estantes vuelve a Inicio desde su atajo y a Tienda desde su acceso principal', () => {
  const Shelves = load('ShelvesScreen');
  const home = renderToStaticMarkup(React.createElement(Shelves, { go: () => {}, params: { back: 'home' } }));
  const store = renderToStaticMarkup(React.createElement(Shelves, { go: () => {} }));
  assert.ok(home.includes('Volver a Inicio') || home.includes('>Inicio<'));
  assert.ok(store.includes('Volver a Tienda') || store.includes('>Tienda<'));
});

test('la tarjeta despliega en el mismo lugar y conserva nombres, ubicación y datos reales', () => {
  const { ShelfListCard } = load('ShelvesUI', true);
  let toggles = 0;
  const props = { shelf: data.listShelves[0], expanded: false, onToggle: () => { toggles += 1; } };
  const tree = ShelfListCard(props);
  const button = React.Children.toArray(tree.props.children)[0];
  assert.deepEqual(button.props.accessibilityState, { expanded: false });
  button.props.onPress();
  assert.equal(toggles, 1);
  const html = renderToStaticMarkup(React.createElement(ShelfListCard, props, 'Detalle existente'));
  for (const value of ['Repisa A', 'Pasillo 1', '1 producto', '1 luz', 'Sin cámara', 'data-details']) assert.ok(html.includes(value), value);
  assert.equal(html.includes('Detalle existente'), false);
  const expanded = renderToStaticMarkup(React.createElement(ShelfListCard, { ...props, expanded: true }, 'Detalle existente'));
  assert.ok(expanded.includes('Detalle existente'));
});

test('los datos ausentes no se convierten en recuentos ficticios ni estados de conexión', () => {
  const { ShelfListCard } = load('ShelvesUI', true);
  const html = renderToStaticMarkup(React.createElement(ShelfListCard, {
    shelf: { id: 'missing', name: 'Estante sin datos' }, expanded: false, onToggle: () => {},
  }));
  for (const text of ['Productos sin consultar', 'Luces sin consultar', 'Sin ubicación']) assert.ok(html.includes(text));
  for (const text of ['undefined', '0 productos', 'Conectado', 'Sin alertas']) assert.equal(html.includes(text), false);
});

test('carga, error y lista vacía no se mezclan ni muestran el estante anterior', () => {
  const Shelves = load('ShelvesScreen');
  try {
    for (const [state, message] of [
      [{ loading: true }, 'Cargando estantes'],
      [{ error: 'internal database error' }, 'No pudimos cargar los estantes'],
      [{ data: [] }, 'Todavía no hay estantes'],
    ]) {
      listState = state;
      const html = renderToStaticMarkup(React.createElement(Shelves, { go: () => {} }));
      assert.ok(html.includes(message));
      assert.equal(html.includes('Repisa A'), false);
      assert.equal(html.includes('internal database error'), false);
    }
  } finally { listState = {}; }
});

test('sin administración no se ofrece crear ni configurar y el vacío no pide hacerlo', () => {
  const Shelves = load('ShelvesScreen');
  try {
    role = 'employee'; listState = { data: [] };
    const html = renderToStaticMarkup(React.createElement(Shelves, { go: () => {} }));
    assert.equal(html.includes('Agregar estante'), false);
    assert.equal(html.includes('Cómo preparar un estante'), false);
    assert.ok(html.includes('Cuando se agreguen estantes'));
  } finally { role = 'owner'; listState = {}; }
});

test('sin tienda se pide seleccionarla sin consultar ni mostrar estantes', () => {
  const Shelves = load('ShelvesScreen');
  try {
    branchId = '';
    const html = renderToStaticMarkup(React.createElement(Shelves, { go: () => {} }));
    assert.ok(html.includes('Elige una tienda'));
    assert.equal(html.includes('Repisa A'), false);
    assert.equal(html.includes('Agregar estante'), false);
  } finally { branchId = 'shop-a'; }
});

test('el contexto de tienda y cuenta reinicia el espacio de trabajo sin arrastrar detalles', () => {
  const Shelves = load('ShelvesScreen');
  const previous = Shelves({ go: () => {} });
  try {
    branchId = 'shop-b';
    const next = Shelves({ go: () => {} });
    assert.notEqual(previous.key, next.key);
  } finally { branchId = 'shop-a'; }
});

test('los controles de lista mantienen actualización, vuelta y bloqueo durante guardado', () => {
  const { ShelfAction, ShelvesPage } = load('ShelvesUI', true);
  const before = reloads;
  const refresh = ShelfAction({ children: 'Actualizar', onPress: ui.useData('listShelves').reload });
  refresh.props.onPress();
  assert.equal(reloads, before + 1);
  const destinations = [];
  for (const back of ['home', 'panel']) {
    const tree = ShelvesPage({ go: route => destinations.push(route), back, busy: true });
    const scroll = React.Children.toArray(tree.props.children)[0];
    const header = React.Children.toArray(scroll.props.children)[0];
    const button = React.Children.toArray(header.props.children)[0];
    assert.equal(button.props.disabled, true);
    button.props.onPress();
  }
  assert.deepEqual(destinations, ['home', 'panel']);
});

// Ejecuta los callbacks reales del detalle y conserva sus hooks entre renders.
function detailHarness(manage = true) {
  const values = [], refs = [], destinations = [];
  let cursor = 0, refCursor = 0;
  hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], next => {
        values[index] = typeof next === 'function' ? next(values[index]) : next;
      }];
    },
    useRef(initial) {
      const index = refCursor++;
      return refs[index] ||= { current: initial };
    },
  };
  let components;
  try { components = load('ShelvesScreen', true); } finally { hooks = null; }
  const props = {
    shelf: data.listShelves[0], manage,
    go: (...args) => destinations.push(args), onChanged: () => { reloads += 1; },
  };
  function render() {
    cursor = 0; refCursor = 0;
    return components.ShelfBody(props);
  }
  function find(predicate) {
    let found;
    function visit(node) {
      if (!React.isValidElement(node) || found) return;
      if (predicate(node)) { found = node; return; }
      if (node.type === components.Sheet && !node.props.visible) return;
      if (node.props.label === 'Cambios en este estante' && !node.props.open) return;
      React.Children.forEach(node.props.children, visit);
    }
    visit(render());
    return found;
  }
  function button(label) {
    const found = find(node => node.props.children === label && typeof node.props.onPress === 'function');
    assert.ok(found, `No se encontró el botón ${label}`);
    return found;
  }
  return { render, find, button, components, destinations };
}

const settle = () => new Promise(resolve => setImmediate(resolve));

test('R6 separa consulta y cambios sin quitar el catálogo, vínculo de cámara o edición', () => {
  const h = detailHarness();
  assert.ok(h.find(node => node.props.title === 'Productos del estante'));
  assert.ok(h.find(node => node.props.title === 'Leche'));
  assert.equal(h.find(node => node.props.children === 'Agregar productos'), undefined);
  h.find(node => node.props.label === 'Cambios en este estante').props.onToggle();
  h.button('Agregar productos');
  h.button('Vincular cámara a este estante');
  h.button('Editar nombre y ubicación');
  h.button('Eliminar estante');
  assert.equal(h.find(node => node.props.children === 'Confirmar eliminación'), undefined);
});

test('R6 un empleado consulta productos sin opciones administrativas y conserva la prueba de luz', async () => {
  const commands = [];
  mutateAction = async (...args) => { commands.push(args); return { status: 'rejected' }; };
  try {
    const h = detailHarness(false);
    assert.equal(h.find(node => node.props.label === 'Cambios en este estante'), undefined);
    h.find(node => node.props.title === 'Leche' && node.props.onPress).props.onPress();
    assert.equal(h.find(node => node.props.children === 'Quitar del estante'), undefined);
    assert.equal(h.find(node => node.props.children === 'Completar tamaño y posición'), undefined);
    h.find(node => node.type === h.components.Sheet && node.props.visible).props.onClose();
    h.find(node => node.props.title === 'Luz 1' && node.props.onPress).props.onPress();
    h.button('Encender 10 s').props.onPress();
    await settle();
    assert.deepEqual(commands, [['testLight', { deviceId: 'n1', channel: 0, durationSeconds: 10 }]]);
    assert.ok(h.find(node => node.props.children === 'La luz no aceptó la prueba. Comprueba que el canal no esté ocupado.'));
  } finally { mutateAction = async () => ({ id: 'ok' }); }
});

test('R6 agregar producto y vincular cámara conservan sus operaciones y asociaciones', async () => {
  const commands = [];
  mutateAction = async (...args) => { commands.push(args); return { id: 'confirmed' }; };
  try {
    const h = detailHarness();
    h.find(node => node.props.label === 'Cambios en este estante').props.onToggle();
    h.button('Agregar productos').props.onPress();
    h.find(node => typeof node.props.onAdd === 'function').props.onAdd('p2');
    await settle();
    h.button('Vincular cámara a este estante').props.onPress();
    h.find(node => typeof node.props.onLink === 'function').props.onLink('cam1');
    await settle();
    assert.deepEqual(commands, [
      ['addShelfProduct', { shelfId: 's1', productId: 'p2' }],
      ['linkShelf', { deviceId: 'cam1', shelfId: 's1' }],
    ]);
  } finally { mutateAction = async () => ({ id: 'ok' }); }
});

test('la guía se agrega al estante desde el mismo menú de cambios', () => {
  const screen = source('../src/screens/devices/ShelvesScreen.js');
  assert.ok(screen.includes('Agregar guía LED al estante'));
  assert.ok(screen.includes("d.mutate('addLight'"));
  assert.ok(screen.includes('shelfId: shelf.id, channel: channel.id'));
  assert.ok(screen.includes('channel.available && !lights.some'), 'Un canal ocupado no se ofrece de nuevo');
  assert.ok(screen.includes('no tiene LEDs libres'));
});

test('R6 retirar un producto con luz exige confirmar y no duplica las operaciones', async () => {
  const commands = [];
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  mutateAction = async (...args) => { commands.push(args); await waiting; return { id: 'confirmed' }; };
  try {
    const h = detailHarness();
    h.find(node => node.props.title === 'Leche' && node.props.onPress).props.onPress();
    h.button('Quitar del estante').props.onPress();
    assert.equal(commands.length, 0);
    const confirm = h.button('Quitar del estante y de la luz');
    confirm.props.onPress();
    confirm.props.onPress();
    assert.deepEqual(commands, [['unassignGuideProduct', { productId: 'p1' }]]);
    const sheet = h.find(node => node.type === h.components.Sheet && node.props.visible);
    assert.equal(sheet.props.busy, true);
    sheet.props.onClose();
    assert.ok(h.find(node => node.type === h.components.Sheet && node.props.visible));
    release();
    await settle();
    assert.deepEqual(commands, [
      ['unassignGuideProduct', { productId: 'p1' }],
      ['removeShelfProduct', { shelfId: 's1', productId: 'p1', withLight: true }],
    ]);
    assert.equal(h.find(node => node.type === h.components.Sheet && node.props.visible), undefined);
  } finally { release(); mutateAction = async () => ({ id: 'ok' }); }
});

test('R6 un fallo al retirar la asociación no retira el producto ni anuncia éxito', async () => {
  const commands = [];
  mutateAction = async (...args) => { commands.push(args); throw new Error('La luz tiene una guía activa.'); };
  try {
    const h = detailHarness();
    h.find(node => node.props.title === 'Leche' && node.props.onPress).props.onPress();
    h.button('Quitar del estante').props.onPress();
    h.button('Quitar del estante y de la luz').props.onPress();
    await settle();
    assert.equal(commands.length, 1);
    assert.ok(h.find(node => node.props.message === 'La luz tiene una guía activa.'));
    assert.equal(h.find(node => node.props.title === 'Listo'), undefined);
    assert.ok(h.find(node => node.type === h.components.Sheet && node.props.visible));
  } finally { mutateAction = async () => ({ id: 'ok' }); }
});

test('R6 eliminar estante requiere confirmación separada y permite conservarlo', async () => {
  const commands = [];
  mutateAction = async (...args) => { commands.push(args); return { id: 'confirmed' }; };
  try {
    const h = detailHarness();
    h.find(node => node.props.label === 'Cambios en este estante').props.onToggle();
    h.button('Eliminar estante').props.onPress();
    assert.equal(commands.length, 0);
    h.button('Conservar estante').props.onPress();
    assert.equal(h.find(node => node.props.children === 'Confirmar eliminación'), undefined);
    h.button('Eliminar estante').props.onPress();
    h.button('Confirmar eliminación').props.onPress();
    await settle();
    assert.deepEqual(commands, [['deleteShelf', { shelfId: 's1' }]]);
  } finally { mutateAction = async () => ({ id: 'ok' }); }
});

test('R6 editar nombre y ubicación conserva el contrato de guardado', async () => {
  const commands = [];
  mutateAction = async (...args) => { commands.push(args); return { id: 'confirmed' }; };
  try {
    const h = detailHarness();
    h.find(node => node.props.label === 'Cambios en este estante').props.onToggle();
    h.button('Editar nombre y ubicación').props.onPress();
    h.find(node => node.props.label === 'Nombre').props.onChangeText('  Bebidas  ');
    h.find(node => node.props.label === 'Ubicación (opcional)').props.onChangeText('  ');
    h.button('Guardar cambios').props.onPress();
    await settle();
    assert.deepEqual(commands, [['updateShelf', { shelfId: 's1', name: 'Bebidas', location: null }]]);
  } finally { mutateAction = async () => ({ id: 'ok' }); }
});

test('R6 el producto se consulta sin pedir medidas ni inventar disponibilidad', () => {
  const h = detailHarness();
  const product = h.find(node => node.props.title === 'Leche' && node.props.onPress);
  assert.equal(product.props.detail, 'SKU-1 · Activo');
  product.props.onPress();
  assert.equal(h.find(node => node.props.children === 'Completar tamaño y posición'), undefined);
});

test('R6 el panel respeta el cierre, bloquea durante cambios y no propaga toques internos', () => {
  const { Sheet } = load('ShelvesScreen', true);
  let closed = 0, stopped = 0;
  for (const busy of [false, true]) {
    const tree = Sheet({ visible: true, title: 'Producto', busy, onClose: () => { closed += 1; } });
    const keyboard = tree.props.children;
    assert.equal(keyboard.props.behavior, 'padding');
    const backdrop = keyboard.props.children;
    const panel = backdrop.props.children;
    panel.props.onPress({ stopPropagation: () => { stopped += 1; } });
    assert.equal(closed, busy ? 2 : 0);
    tree.props.onRequestClose();
    backdrop.props.onPress();
  }
  assert.equal(stopped, 2);
  assert.equal(closed, 2);
});

test('R6 las luces conservan cambiar producto, dejar sin producto y cambiar nombre', async () => {
  const commands = [];
  const previous = data.readShelf.products;
  data.readShelf.products = [...previous, { id: 'p2', name: 'Pan', sku: 'SKU-2' }];
  mutateAction = async (...args) => { commands.push(args); return { id: 'confirmed' }; };
  try {
    const h = detailHarness();
    const openLight = () => h.find(node => node.props.title === 'Luz 1' && node.props.onPress).props.onPress();
    openLight();
    h.button('Cambiar producto').props.onPress();
    h.find(node => node.props.accessibilityLabel === 'Asociar Pan').props.onPress();
    await settle();
    openLight();
    h.button('Desvincular LED del producto').props.onPress();
    await settle();
    openLight();
    h.button('Cambiar nombre').props.onPress();
    h.find(node => node.props.label === 'Nombre').props.onChangeText('  Guía de bebidas  ');
    h.button('Guardar nombre').props.onPress();
    await settle();
    assert.deepEqual(commands, [
      ['assignGuideProduct', { productId: 'p2', guidePointId: 'l1', replaceProductId: 'p1' }],
      ['unassignGuideProduct', { productId: 'p1' }],
      ['updateLight', { deviceId: 'n1', lightId: 'l1', name: 'Guía de bebidas', shelfId: 's1', channel: 0 }],
    ]);
  } finally {
    data.readShelf.products = previous;
    mutateAction = async () => ({ id: 'ok' });
  }
});

test('desvincular la guía LED pide confirmación y libera el canal', async () => {
  const commands = [];
  mutateAction = async (...args) => { commands.push(args); return { id: 'l1', deleted: true }; };
  try {
    const h = detailHarness();
    h.find(node => node.props.title === 'Luz 1' && node.props.onPress).props.onPress();
    h.button('Desvincular guía LED del estante').props.onPress();
    assert.equal(commands.length, 0, 'Primero se confirma');
    h.button('Confirmar desvinculación').props.onPress();
    await settle();
    assert.deepEqual(commands, [['unlinkLight', { deviceId: 'n1', lightId: 'l1' }]]);
  } finally { mutateAction = async () => ({ id: 'ok' }); }
});

test('R6 una prueba aceptada pide comprobar la luz y no asegura encendido físico', async () => {
  mutateAction = async () => ({ status: 'applied' });
  try {
    const h = detailHarness();
    h.find(node => node.props.title === 'Luz 1' && node.props.onPress).props.onPress();
    h.button('Encender 10 s').props.onPress();
    await settle();
    assert.ok(h.find(node => node.props.children === 'Envío aceptado para Luz 1; comprueba la luz (10 s).'));
  } finally { mutateAction = async () => ({ id: 'ok' }); }
});

test('Estantes abre el traslado de su cámara con el origen correcto y actualiza tras confirmar', () => {
  const previous = { ...data.readShelf };
  data.readShelf.cameraNodeId = 'cam1';
  data.readShelf.cameraName = 'Cámara bebidas';
  try {
    const h = detailHarness();
    h.button('Cambiar estante de la cámara').props.onPress();
    const panel = h.find(node => node.props.equipment?.kind === 'camera');
    assert.ok(panel);
    assert.deepEqual(panel.props.equipment, { kind: 'camera', deviceId: 'cam1', name: 'Cámara bebidas' });
    assert.equal(panel.props.source.id, 's1');
    const count = reloads;
    panel.props.onMoved('Asignación confirmada');
    assert.ok(reloads > count);
    assert.equal(h.find(node => node.props.equipment?.kind === 'camera'), undefined);
  } finally { Object.assign(data.readShelf, previous); }
});

test('la luz no se mueve entre estantes: conserva su vínculo con el producto', () => {
  const h = detailHarness();
  h.find(node => node.props.title === 'Luz 1' && node.props.onPress).props.onPress();
  assert.equal(h.find(node => node.props.children === 'Cambiar de estante'), undefined);
  assert.ok(h.find(node => node.props.children === 'Cambiar producto'));
});

test('personal sin administración no recibe acciones de reasignación', () => {
  const previous = data.readShelf.cameraNodeId;
  data.readShelf.cameraNodeId = 'cam1';
  try {
    const h = detailHarness(false);
    assert.equal(h.find(node => node.props.children === 'Cambiar estante de la cámara'), undefined);
    h.find(node => node.props.title === 'Luz 1' && node.props.onPress).props.onPress();
    assert.equal(h.find(node => node.props.children === 'Cambiar de estante'), undefined);
  } finally { data.readShelf.cameraNodeId = previous; }
});
