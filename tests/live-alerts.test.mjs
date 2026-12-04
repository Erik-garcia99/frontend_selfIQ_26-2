import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import * as model from '../src/screens/alerts/liveAlertsModel.js';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const root = fileURLToPath(new URL('../src/', import.meta.url));
const Field = () => null;

function harness({ list = async () => ({ items: [] }), acknowledge = async () => ({}) } = {}) {
  const slots = [], effects = [], queued = [], polls = [], applied = [], writes = [], queries = [];
  const cache = new Map();
  let cursor = 0;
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
      if (id === './liveAlertsModel') return model;
      if (id.includes('/components/layout')) return { BottomNav: () => null };
      if (id.includes('/components/BranchSwitcher') || id.includes('/components/ArrowUpRight')) return { __esModule: true, default: () => null };
      if (id.includes('/components/account')) return { AccountField: Field, AccountIcon: () => null };
      if (id.includes('/components/safeArea')) return { useSafeInsets: () => ({ bottom: 0 }) };
      if (id.includes('/context/')) return {};
      if (id.includes('/services/alertsService')) return {
        listAlerts: (...args) => { queries.push(args); return list(...args); },
        listAlertLocations: async () => [],
        acknowledgeAlert: (...args) => { writes.push(args); return acknowledge(...args); },
      };
      if (id === './alertsPolling') return { pollAlerts: config => {
        const poll = { config, stopped: false };
        polls.push(poll);
        return () => { poll.stopped = true; };
      } };
      if (!id.startsWith('.')) return require(id);
      return load(resolve(dirname(filename), `${id.replace(/\.js$/, '')}.js`));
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
  const live = load(resolve(root, 'screens/alerts/LiveAlertsScreen.js'));
  const controller = live.ConnectedAlerts;
  const ui = load(resolve(root, 'screens/alerts/LiveAlertsUI.js'));
  return {
    ui, polls, applied, writes, queries,
    view: props => live.LiveAlertsView({ branchId: 'shop', filters: { status: 'active', offset: 0 }, ...props }),
    card: props => live.LiveAlertCard(props),
    render(props = {}) {
      cursor = 0;
      const tree = controller({ branchId: 'shop', accessToken: 'session', go: () => {}, ...props });
      while (queued.length) queued.shift()();
      return tree.props;
    },
    filters(filters = {}) {
      cursor = 0;
      return ui.AlertsFilterPanel({ filters, onApply: next => applied.push(next), onClear: () => applied.push('clear') });
    },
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

test('prioriza pendientes y urgentes dentro de la página sin mutar la respuesta', () => {
  const items = [
    { id: 1, status: 'acknowledged', severity: 'critical' },
    { id: 2, status: 'open', severity: 'warning' },
    { id: 3, status: 'open', severity: 'critical' },
  ];
  assert.deepEqual(model.prioritizeAlerts(items).map(item => item.id), [3, 2, 1]);
  assert.deepEqual(items.map(item => item.id), [1, 2, 3]);
});

test('fechas de filtro son días locales completos con zona explícita, sin fechas imposibles', () => {
  const draft = model.filterDraft({});
  const next = model.applyAlertFilters({ ...draft, since: '03/12/2026', until: '03/12/2026' });
  assert.deepEqual(next.errors, {});
  const start = new Date(next.filters.since), end = new Date(next.filters.until);
  assert.equal(start.getDate(), 3);
  assert.equal(start.getHours(), 0);
  assert.equal(end.getHours(), 23);
  assert.equal(end.getMilliseconds(), 999);
  assert.ok(next.filters.since.endsWith('Z'));
  assert.equal(model.filterDraft(next.filters).since, '03/12/2026');
  for (const since of ['31/02/2026', '29/02/2026', '99/13/2026', '2026-12-03']) {
    assert.ok(model.applyAlertFilters({ ...draft, since }).errors.since);
  }
  assert.ok(model.applyAlertFilters({ ...draft, since: '04/12/2026', until: '03/12/2026' }).errors.until);
  assert.deepEqual(model.applyAlertFilters({ ...draft, since: '29/02/2024' }).errors, {});
});

test('filtros solo se aplican al confirmar; errores conservan el borrador', () => {
  const screen = harness();
  const field = label => find(screen.filters(), Field, p => p.label === label);
  field('Desde').onChangeText('31/02/2026');
  assert.equal(screen.applied.length, 0);
  find(screen.filters(), screen.ui.AlertButton, p => p.children === 'Aplicar filtros').onPress();
  assert.ok(field('Desde').error);
  assert.equal(field('Desde').value, '31/02/2026');
  assert.equal(screen.applied.length, 0);
  field('Desde').onChangeText('03/12/2026');
  find(screen.filters(), screen.ui.AlertButton, p => p.children === 'Aplicar filtros').onPress();
  assert.equal(screen.applied.length, 1);
  assert.equal(screen.applied[0].offset, 0);
});

test('los códigos opcionales conservan los filtros existentes y se validan sin jerga', () => {
  const draft = model.filterDraft({ node_id: 'bad' });
  assert.equal(model.applyAlertFilters(draft).errors.node_id, 'Revisa el código del equipo.');
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  assert.equal(model.applyAlertFilters({ ...draft, node_id: id }).filters.node_id, id);
});

test('no muestra fechas inventadas o mensajes internos y mantiene advertencia de revisión incompleta', () => {
  assert.equal(model.formatAlertDate(null), '');
  assert.equal(model.formatAlertDate('invalid'), '');
  assert.equal(model.alertDescription({ alert_type: 'node_offline', message: 'heartbeat HTTP backend' }), 'No hemos recibido información reciente de este equipo.');
  assert.equal(model.alertDescription({ message: 'Revisa el pasillo 2' }), 'Revisa el pasillo 2');
  assert.ok(model.checksIncomplete({ items: [] }));
  const monitor = { last_success_at: '2026-12-03T12:00:00Z', error: false };
  assert.equal(model.checksIncomplete({ monitor, visual_monitor: monitor, sources: { node_offline: 'signed_heartbeat_monitor' } }), false);
  assert.ok(model.checksIncomplete({ monitor, visual_monitor: monitor, sources: { environment: 'not_connected' } }));
});

test('consulta mantiene tienda, sesión y filtros; respuestas previas no pisan otra selección', async () => {
  const screen = harness();
  const initial = screen.render();
  const old = screen.polls[0];
  await old.config.load();
  assert.deepEqual(screen.queries[0], ['session', 'shop', { status: 'active', alert_type: '', offset: 0 }]);
  initial.onChange({ status: 'resolved' });
  screen.render();
  assert.equal(old.stopped, true);
  old.config.onData({ items: [{ id: 'stale' }] });
  assert.equal(screen.render().result, null);
  screen.polls.at(-1).config.onData({ items: [{ id: 'current' }] });
  assert.equal(screen.render().result.items[0].id, 'current');
  screen.unmount();
  assert.equal(screen.polls.at(-1).stopped, true);
});

test('marcar vista espera al servidor, evita doble envío y no resuelve localmente la alerta', async () => {
  let resolveWrite;
  const screen = harness({ acknowledge: () => new Promise(resolve => { resolveWrite = resolve; }) });
  screen.render();
  screen.polls[0].config.onData({ items: [{ id: 'alert', status: 'open' }] });
  const acknowledge = screen.render().onAcknowledge;
  const pending = acknowledge('alert');
  await acknowledge('alert');
  assert.equal(screen.writes.length, 1);
  assert.equal(screen.render().notice, null);
  assert.equal(screen.render().result.items[0].status, 'open');
  resolveWrite({});
  await pending;
  assert.equal(screen.render().notice.message, 'Alerta marcada como vista.');
  assert.equal(screen.render().result.items[0].status, 'open');
  assert.ok(screen.polls.length > 1);
});

test('fallo de atención no se transforma en éxito y permite reintento', async () => {
  const screen = harness({ acknowledge: async () => { throw new Error('HTTP SQL'); } });
  await screen.render().onAcknowledge('alert');
  assert.equal(screen.render().notice.error, true);
  assert.equal(screen.render().notice.message.includes('HTTP'), false);
  await screen.render().onAcknowledge('alert');
  assert.equal(screen.writes.length, 2);
});

test('respuesta de atención tras salir no muestra confirmación en la pantalla desmontada', async () => {
  let resolveWrite;
  const screen = harness({ acknowledge: () => new Promise(resolve => { resolveWrite = resolve; }) });
  const pending = screen.render().onAcknowledge('alert');
  screen.unmount();
  resolveWrite({});
  await pending;
  assert.equal(screen.render().notice, null);
});

test('errores de consulta no se convierten en una lista vacía de normalidad', () => {
  const screen = harness();
  screen.render();
  screen.polls[0].config.onError({ status: 500, message: 'private internal' });
  assert.equal(screen.render().result, null);
  assert.equal(screen.render().error.includes('private'), false);
});

test('pestañas, paginación y gestión de ubicaciones conservan sus destinos', () => {
  const screen = harness();
  const changes = [], destinations = [];
  const tree = screen.view({
    result: { items: [], has_more: true, locations: [] }, locationsVisible: true, canEditLocations: true,
    onChange: value => changes.push(value), go: value => destinations.push(value),
  });
  find(tree, screen.ui.AlertChoices, props => props.label === 'Ver alertas').onChange('all');
  find(tree, screen.ui.AlertButton, props => props.children === 'Página siguiente').onPress();
  find(tree, screen.ui.AlertButton, props => props.children === 'Configurar equipos').onPress();
  assert.deepEqual(changes, [{ status: 'all' }, { offset: 50 }]);
  assert.deepEqual(destinations, ['registered-devices']);
  assert.equal(find(screen.view({ result: { items: [] } }), screen.ui.AlertButton, props => props.children === 'Configurar equipos'), null);
});

test('solo alertas abiertas ofrecen marcar vista, sin resolverlas ni cambiar inventario', () => {
  const screen = harness();
  const ids = [];
  for (const status of ['open', 'acknowledged', 'resolved']) {
    const tree = screen.card({ alert: { id: 'event', status }, onAcknowledge: id => ids.push(id) });
    const button = find(tree, screen.ui.AlertButton);
    if (status === 'open') button.onPress();
    else assert.equal(button, null);
  }
  assert.deepEqual(ids, ['event']);
});

test('cambiar filtros mientras se marca una alerta impide confirmaciones de la selección anterior', async () => {
  let resolveWrite;
  const screen = harness({ acknowledge: () => new Promise(resolve => { resolveWrite = resolve; }) });
  const pending = screen.render().onAcknowledge('alert');
  screen.render().onChange({ status: 'all' });
  screen.render();
  resolveWrite({});
  await pending;
  assert.equal(screen.render().notice, null);
});
