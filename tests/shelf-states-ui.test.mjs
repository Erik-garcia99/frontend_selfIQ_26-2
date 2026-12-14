import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const screen = read('../src/screens/shelf/ShelfStatesScreen.js');
const ui = read('../src/screens/shelf/ShelfStatesUI.js');
const theme = read('../src/theme/shelfStates.js');

test('Ocupación por cámara usa el marco del rediseño y conserva su ruta', () => {
  assert.match(screen, /<ShelfStatesPage go=\{go\} busy=\{loading\}>/);
  assert.match(ui, /appearance="soft"/);
  assert.match(ui, /go\('panel'\)/);
  assert.match(ui, /Ocupación por cámara/);
  assert.equal(screen.includes("components/layout"), false);
});

test('se conservan consulta, actualización y umbrales según permisos', () => {
  assert.match(screen, /useShelfStates\(\{ branchId, accessToken \}\)/);
  assert.match(screen, /onPress=\{refresh\}/);
  assert.match(screen, /canEdit=\{canManage\(user\)\}/);
  assert.match(screen, /onEdit=\{\(\) => go\('thresholds'\)\}/);
});

test('carga, error, tienda ausente y sin zonas siguen siendo estados distintos', () => {
  assert.match(screen, /loading && !states/);
  assert.match(screen, /tone="error" title="No se pudo consultar"/);
  assert.match(screen, /title="Elige una tienda"/);
  assert.match(screen, /title="Sin zonas configuradas"/);
});

test('el estado de la zona se muestra con símbolo, color y palabra', () => {
  const tones = ui.slice(ui.indexOf('const TONES'), ui.indexOf('const QUALITY'));
  for (const label of ['Adecuado', 'Medio', 'Bajo', 'Agotado', 'Desconocido']) {
    assert.ok(tones.includes(`label: '${label}'`), label);
  }
  assert.match(ui, /symbol: '✓'/);
  assert.match(ui, /\$\{tone\.symbol\} \$\{tone\.label\}/);
  assert.match(ui, /La cámara se movió; recalibra la zona/);
});

test('los colores salen del tema y no hay hex sueltos en los archivos nuevos', () => {
  assert.match(theme, /import \{ homeTokens as T \} from '\.\/home'/);
  assert.equal(/#[0-9A-Fa-f]{3,8}/.test(theme), false);
  assert.equal(/#[0-9A-Fa-f]{3,8}/.test(ui), false);
  assert.equal(/#[0-9A-Fa-f]{3,8}/.test(screen), false);
});
