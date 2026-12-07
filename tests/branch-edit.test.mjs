import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  branchCustomerStatus,
  branchStaffStatus,
  branchOpeningStatus,
  evaluateBranchScheduleClient,
  formatOperatingDays,
  isValidTime24,
  shiftTimeMinutes,
} from '../src/utils/branchStatus.js';
import { BRANCH_EDIT_ROUTE, canOpenStaffRoute, visiblePanelSections } from '../src/utils/staffAccess.js';

test('evaluación de horario respeta zona horaria, días y cierre temporal', () => {
  // 2026-11-30 15:30 UTC: 07:30 en Tijuana (cerrado), 10:30 en Cancún (abierto)
  const instant = new Date('2026-11-30T15:30:00Z');
  const tj = evaluateBranchScheduleClient({
    timezone: 'America/Tijuana',
    opening_time: '09:00',
    closing_time: '21:00',
    operating_days: [1, 2, 3, 4, 5],
  }, instant);
  assert.equal(tj.isOpen, false);
  assert.equal(tj.status, 'closed');

  const cun = evaluateBranchScheduleClient({
    timezone: 'America/Cancun',
    opening_time: '09:00',
    closing_time: '21:00',
    operating_days: [1, 2, 3, 4, 5],
  }, instant);
  assert.equal(cun.isOpen, true);
  assert.equal(cun.status, 'open');

  const tempClosed = evaluateBranchScheduleClient({
    timezone: 'America/Cancun',
    opening_time: '09:00',
    closing_time: '21:00',
    is_temporarily_closed: true,
  }, instant);
  assert.equal(tempClosed.isOpen, false);
  assert.equal(tempClosed.status, 'temporarily_closed');
});

test('branchStaffStatus y branchCustomerStatus muestran Offline cuando está fuera de horario', () => {
  const closedStaff = branchStaffStatus({
    id: 'b1',
    name: 'Centro',
    is_online: false,
    gateway_online: true,
    is_open: false,
    schedule_status: 'closed',
    opening_time: '09:00',
    closing_time: '21:00',
  });
  assert.equal(closedStaff.online, false);
  assert.equal(closedStaff.triggerText, 'Offline');
  assert.match(closedStaff.detailText, /Fuera de horario/);

  const openCustomer = branchCustomerStatus({
    id: 'b1',
    is_open: true,
    schedule_status: 'open',
    opening_time: '09:00',
    closing_time: '21:00',
  });
  assert.equal(openCustomer.online, true);
  assert.equal(openCustomer.pill, 'Online');

  const closedCustomer = branchCustomerStatus({
    id: 'b1',
    is_open: false,
    schedule_status: 'closed',
    opening_time: '09:00',
    closing_time: '21:00',
  });
  assert.equal(closedCustomer.online, false);
  assert.equal(closedCustomer.pill, 'Cerrado');
});

test('helpers de tiempo y días de operación', () => {
  assert.equal(isValidTime24('09:00'), true);
  assert.equal(isValidTime24('24:00'), false);
  assert.equal(shiftTimeMinutes('09:00', 30), '09:30');
  assert.equal(shiftTimeMinutes('00:00', -30), '23:30');
  assert.equal(formatOperatingDays([1, 2, 3, 4, 5]), 'Lun a Vie');
  assert.equal(formatOperatingDays([1, 2, 3, 4, 5, 6, 7]), 'Todos los días');
});

test('permisos ocultan branch-edit a RRHH y empleados, pero lo muestran a owner, manager y gerencia', () => {
  for (const role of ['owner', 'manager', 'gerencia']) {
    assert.equal(canOpenStaffRoute(BRANCH_EDIT_ROUTE, { role }), true);
    assert.equal(visiblePanelSections({ role }).editBranch, true);
  }
  for (const role of ['rh', 'employee', 'staff']) {
    assert.equal(canOpenStaffRoute(BRANCH_EDIT_ROUTE, { role }), false);
    assert.equal(visiblePanelSections({ role }).editBranch, false);
  }
});

test('AppNavigator, Panel, Settings, BranchSwitcher y CustomerHome cablean edición y estado por horario', () => {
  const nav = fs.readFileSync(new URL('../src/app/AppNavigator.js', import.meta.url), 'utf8');
  assert.ok(nav.includes("'branch-edit': EditBranch"));

  const panel = fs.readFileSync(new URL('../src/screens/PanelScreen.js', import.meta.url), 'utf8');
  assert.ok(panel.includes("go('branch-edit')"));

  const settings = fs.readFileSync(new URL('../src/screens/settings/SettingsScreen.js', import.meta.url), 'utf8');
  assert.equal(settings.includes("go('branch-edit')"), false, 'La información de tienda tiene su acceso principal en Tienda');

  const switcher = fs.readFileSync(new URL('../src/components/BranchSwitcher.js', import.meta.url), 'utf8');
  assert.ok(switcher.includes('<BranchSelector'));
  const selector = fs.readFileSync(new URL('../src/components/BranchSelector.js', import.meta.url), 'utf8');
  assert.ok(selector.includes('branchOpeningStatus'), 'El selector compartido conserva el estado por horario');

  const customerHome = fs.readFileSync(new URL('../src/screens/customer/CustomerHomeScreen.js', import.meta.url), 'utf8');
  assert.ok(customerHome.includes('branchOpeningStatus'), 'El Inicio del cliente muestra horario, no estado de conexión');
});

test('el selector distingue horario de conexión del equipo principal', () => {
  const open = branchOpeningStatus({ is_open: true, is_online: false, gateway_online: false });
  assert.equal(open.label, 'Abierta');
  assert.equal(open.tone, 'open');
  const closed = branchOpeningStatus({ is_open: false, gateway_online: true });
  assert.equal(closed.label, 'Cerrada');
  assert.equal(closed.tone, 'closed');
  assert.equal(branchOpeningStatus({ schedule_status: 'open' }).label, 'Abierta');
  assert.equal(branchOpeningStatus({ schedule_status: 'temporarily_closed' }).detail, 'Cerrada temporalmente');
});

test('sin horario o con consulta pendiente/fallida no inventa apertura ni cierre', () => {
  assert.equal(branchOpeningStatus({ schedule_status: 'unconfigured', is_online: true }).label, 'Sin horario');
  assert.equal(branchOpeningStatus({ is_online: true }).tone, 'neutral');
  assert.equal(branchOpeningStatus(null).tone, 'neutral');
  assert.equal(branchOpeningStatus({ is_open: true }, { loading: true }).label, 'Consultando…');
  assert.equal(branchOpeningStatus({ is_open: true }, { error: 'HTTP 500' }).tone, 'neutral');
});
