import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const dialog = read('../src/components/FeedbackDialog.js');
const icon = read('../src/components/FeedbackIcon.js');
const theme = read('../src/theme/feedback.js');

test('el diálogo usa el lenguaje visual vigente', () => {
  assert.match(dialog, /import FeedbackIcon from '\.\/FeedbackIcon'/);
  assert.match(dialog, /feedbackStyles as F/);
  assert.equal(dialog.includes('theme/dialog'), false);
  assert.equal(dialog.includes('theme/colors'), false);
  assert.equal(dialog.includes('GLYPH'), false);
  assert.match(dialog, /F\.panel/);
  assert.match(theme, /borderRadius: 24/);
  assert.match(theme, /backgroundColor: T\.surface/);
  assert.match(theme, /minHeight: 48/);
  assert.match(dialog, /accessibilityRole="alert"/);
});

test('la advertencia usa ámbar, icono y palabra, nunca solo color', () => {
  assert.match(dialog, /variant === 'warning' && F\.iconWarning/);
  assert.match(theme, /iconWarning: \{ backgroundColor: T\.warningSoft \}/);
  assert.match(icon, /warning: T\.warningInk/);
  assert.match(dialog, /onPress=\{close\}/);
  assert.match(dialog, /event\.stopPropagation\(\)/);
});

test('la acción única se bloquea mientras se procesa', () => {
  assert.match(dialog, /disabled=\{busy\}/);
  assert.match(dialog, /busy && F\.disabled/);
  assert.match(dialog, /busy \? 'Procesando…' : actionLabel/);
  assert.match(dialog, /error && code/);
});
