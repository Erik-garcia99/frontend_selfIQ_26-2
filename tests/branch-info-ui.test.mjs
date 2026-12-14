import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const screen = read('../src/screens/branches/EditBranchScreen.js');
const ui = read('../src/screens/branches/BranchUI.js');
const theme = read('../src/theme/branch.js');

test('Información de la tienda usa el marco del rediseño sin cambiar su ruta', () => {
  assert.match(screen, /<BranchPage go=\{go\}/);
  assert.match(ui, /appearance="soft"/);
  assert.match(ui, /onPress=\{\(\) => go\(back\)\}/);
  assert.match(ui, /backLabel = 'Tienda'/);
  assert.match(ui, /accessibilityLabel=\{`Volver a \$\{backLabel\}`\}/);
  assert.match(screen, /<BranchCard title="Datos de la tienda">/);
  assert.match(screen, /<BranchCard title="Aforo">/);
});

test('el horario queda simple: dos horas y días, sin pasos de 30 minutos ni presets', () => {
  assert.equal(screen.includes('-30m'), false);
  assert.equal(screen.includes('+30m'), false);
  assert.equal(screen.includes('Restar 30 minutos'), false);
  assert.equal(screen.includes('OPEN_PRESETS'), false);
  assert.equal(screen.includes('CLOSE_PRESETS'), false);
  assert.match(screen, /label="Abre"/);
  assert.match(screen, /label="Cierra"/);
  assert.match(screen, /<BranchChoices options=\{WEEKDAYS\}/);
});

test('el estado del horario usa símbolo y palabra, sin mezclar conexión', () => {
  for (const text of ['Abierta ahora', 'Cerrada ahora', 'Cerrada temporalmente', 'Sin horario definido']) {
    assert.match(screen, new RegExp(text));
  }
  assert.match(ui, /<BranchStatusIcon state=\{state\} \/>/);
  assert.match(screen, /state: 'open'/);
  assert.match(ui, /accessibilityLiveRegion="polite"/);
  assert.equal(screen.includes('Online ·'), false);
  assert.equal(screen.includes('Offline ·'), false);
});

test('carga, error y ausencia de sucursal siguen siendo estados distintos', () => {
  assert.match(screen, /<BranchNotice title="Sin sucursal">/);
  assert.match(screen, /<BranchLoading>/);
  assert.match(screen, /<BranchNotice title="No pudimos cargar la tienda">/);
  assert.match(screen, /<BranchAction secondary onPress=\{retryLoad\}>Reintentar/);
});

test('se conservan el payload, la validación y la confirmación reales', () => {
  assert.match(screen, /updateBranch\(branchId, payload, accessToken\)/);
  assert.match(screen, /opening_time: form\.scheduleEnabled \? form\.opening_time\.trim\(\) : null/);
  assert.match(screen, /operating_days: form\.operating_days/);
  assert.match(screen, /is_temporarily_closed: Boolean\(form\.is_temporarily_closed\)/);
  assert.match(screen, /<FeedbackDialog/);
  assert.match(screen, /title: 'Tienda actualizada'/);
});

test('los colores salen del tema y no hay hex sueltos en el componente', () => {
  assert.match(theme, /homeTokens as T/);
  assert.equal(screen.includes('#'), false);
  assert.equal(ui.includes('#'), false);
});
