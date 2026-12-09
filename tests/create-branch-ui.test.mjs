import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const screen = read('../src/screens/branches/CreateBranchScreen.js');
const ui = read('../src/screens/branches/BranchUI.js');
const theme = read('../src/theme/branch.js');
const edit = read('../src/screens/branches/EditBranchScreen.js');

test('Agregar tienda usa el marco compartido sin selector de tienda', () => {
  assert.match(screen, /<BranchPage go=\{go\} busy=\{task\.loading\} title="Agregar tienda" back="panel"/);
  assert.match(screen, /showBranchSwitcher=\{false\}/);
  assert.match(ui, /showBranchSwitcher = true/);
  assert.equal(screen.includes('components/ui'), false);
});

test('Información de la tienda conserva su marco por defecto', () => {
  assert.match(ui, /title = 'Información de la tienda', back = 'panel', backLabel = 'Tienda'/);
  assert.match(edit, /<BranchPage go=\{go\} busy=\{busy\}/);
  assert.match(ui, /appearance="soft"/);
});

test('el alta conserva sus campos, validación y servicio', () => {
  assert.match(screen, /Nombre de la tienda/);
  assert.match(screen, /Dirección/);
  assert.match(screen, /Rubro del negocio/);
  assert.match(screen, /Clave de la empresa/);
  assert.match(screen, /<BranchTimeZone value=\{form\.timezone\} options=\{mexicanTimezones\}/);
  assert.match(screen, /createBranch\(/);
  assert.match(screen, /form\.name\.trim\(\)\.length < 2/);
  assert.match(screen, /form\.address\.trim\(\)\.length < 5/);
  assert.match(screen, /Completa la clave de la empresa, el nombre, la dirección y el rubro de la tienda\./);
});

test('el resultado y la clave emitida usan el nuevo lenguaje visual', () => {
  assert.match(screen, /variant: 'success', title: 'Tienda creada'/);
  assert.match(screen, /<BranchTokenSheet visible=\{Boolean\(issued\)\}/);
  assert.match(ui, /Ya la guardé/);
  assert.match(ui, /Selecciona y copia esta clave/);
  assert.match(screen, /No es la clave global de la empresa\./);
  assert.equal(/Raspberry/i.test(screen), false, 'No se nombran equipos técnicos');
});

test('el panel de la clave limita su altura y se desplaza dentro', () => {
  assert.match(theme, /modal: \{ maxHeight: '88%', backgroundColor: B\.surface, borderRadius: 24, overflow: 'hidden' \}/);
  assert.match(theme, /modalScroll: \{ padding: 20, gap: 12 \}/);
  assert.match(ui, /accessibilityViewIsModal/);
});
