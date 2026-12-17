import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const screen = read('../src/screens/shelf/ThresholdsScreen.js');
const ui = read('../src/screens/shelf/ThresholdsUI.js');
const theme = read('../src/theme/thresholds.js');

test('umbrales usa el diseño actual y regresa a ocupación por cámara', () => {
  assert.ok(!screen.includes('components/layout'));
  assert.match(screen, /<ThresholdsPage/);
  assert.match(ui, /go\('shelf-states'\)/);
  assert.match(ui, /active="panel" appearance="soft"/);
  assert.match(theme, /homeTokens as T/);
  assert.ok(!/#[0-9a-f]{3,8}/i.test(ui + theme));
});

test('conserva los cuatro campos, etiquetas por zona y ayuda persistente', () => {
  for (const field of ['empty', 'low', 'medium', 'samples']) {
    assert.ok(ui.includes(`draft.${field}`));
    assert.ok(ui.includes(`onChange('${field}', text)`));
  }
  assert.match(ui, /accessibilityLabel=\{`\$\{label\} · \$\{zone\}`\}/);
  assert.match(ui, /accessibilityHint=\{hint\}/);
  assert.match(ui, /KeyboardAvoidingView/);
  assert.match(ui, /keyboardShouldPersistTaps="handled"/);
  assert.match(theme, /minHeight: 52/);
});

test('mantiene permisos y bloquea campos y navegación durante el guardado', () => {
  assert.match(screen, /const editable = canManage\(user\)/);
  assert.match(screen, /if \(!editable \|\| saving \|\| loading\) return/);
  assert.match(screen, /saving=\{saving === item.roi_id\}/);
  assert.match(ui, /editable=\{editable && !busy\}/);
  assert.match(ui, /disabled=\{!editable \|\| busy\}/);
  assert.match(ui, /appearance="soft" disabled=\{busy\}/);
});

test('conserva el contrato y confirma el guardado sin avisos confusos', () => {
  for (const field of ['base_version', 'expected_product_id', 'visual_capacity_units',
    'threshold_empty_pct', 'threshold_low_pct', 'threshold_medium_pct', 'confirm_samples',
    'virtual_slots_enabled', 'slots_rows', 'slots_cols']) assert.ok(screen.includes(`${field}:`));
  assert.match(screen, /validateThresholds\(drafts\[item.roi_id\] \|\| \{\}\)/);
  assert.match(screen, /setMessage\('Umbrales guardados\.'\)/);
  assert.doesNotMatch(screen, /todavía no se aplica|Cómo se guardan los cambios/);
  assert.match(screen, /failure.status === 409/);
});

test('distingue error, carga, tienda ausente y zonas vacías', () => {
  assert.match(screen, /title="Elige una tienda"/);
  assert.match(screen, /tone="error" title="Revisa esto"/);
  assert.match(screen, /!loading && !error && branchId && items.length === 0/);
  assert.match(screen, /Recargar configuración/);
});
