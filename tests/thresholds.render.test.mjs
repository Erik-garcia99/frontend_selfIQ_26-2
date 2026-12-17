import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, Module } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve('expo/package.json'));
const { transformSync } = expoRequire('@babel/core');
const wrap = ({ children }) => React.createElement('div', null, children);
const filename = fileURLToPath(new URL('../src/screens/shelf/ThresholdsUI.js', import.meta.url));
const mod = new Module(filename);
mod.filename = filename;
mod.paths = Module._nodeModulePaths(dirname(filename));
mod.require = id => {
  if (id === 'react') return React;
  if (id === 'react-native') return {
    View: wrap, Text: wrap, ScrollView: wrap, KeyboardAvoidingView: wrap,
    Platform: { OS: 'android' },
    Pressable: ({ children, disabled }) => React.createElement('button', { disabled }, children),
    TextInput: ({ accessibilityLabel, value, editable }) =>
      React.createElement('input', { 'aria-label': accessibilityLabel, value, readOnly: !editable, onChange: () => {} }),
  };
  if (id === '../../components/layout') return { BottomNav: () => null };
  if (id === '../../components/account') return { AccountIcon: () => null };
  if (id === '../../components/safeArea') return { useSafeInsets: () => ({ top: 0, bottom: 0 }) };
  if (id === '../../theme/home') return { homeTokens: {} };
  if (id === '../../theme/shelfStates') return { shelfStateStyles: {} };
  if (id === '../../theme/thresholds') return { thresholdStyles: {} };
  if (id === './ShelfStatesUI') return {
    ShelfStatesAction: ({ children, disabled, loading }) =>
      React.createElement('button', { disabled: disabled || loading }, loading ? 'Guardando…' : children),
  };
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
const { ThresholdCard, ThresholdsPage } = mod.exports;
const props = {
  item: { roi_id: 'roi-1', roi_name: 'Zona de pan', shelf_name: 'Estante A', sku: 'PAN-01' },
  draft: { empty: '5', low: '25', medium: '60', samples: '3' },
  editable: true, busy: false, saving: false, onChange: () => {}, onSave: () => {},
};

test('renderiza identidad de zona y valores guardados en los cuatro campos', () => {
  const html = renderToStaticMarkup(React.createElement(ThresholdCard, props));
  for (const text of ['Zona de pan', 'Estante A', 'PAN-01', 'Guardar en el sistema']) assert.ok(html.includes(text));
  assert.equal((html.match(/<input/g) || []).length, 4);
  for (const value of Object.values(props.draft)) assert.ok(html.includes(`value="${value}"`));
  assert.ok(!html.includes('readOnly=""'));
});

test('sin permisos o durante guardado no permite editar ni enviar de nuevo', () => {
  for (const state of [{ editable: false }, { busy: true, saving: true }]) {
    const html = renderToStaticMarkup(React.createElement(ThresholdCard, { ...props, ...state }));
    assert.equal((html.match(/readOnly=""/g) || []).length, 4);
    assert.ok(html.includes('disabled=""'));
    if (state.saving) assert.ok(html.includes('Guardando…'));
  }
});

test('marco renderiza título, explicación y contenido sin depender del backend', () => {
  const html = renderToStaticMarkup(React.createElement(ThresholdsPage, { go: () => {}, busy: false }, 'Formulario'));
  assert.ok(html.includes('Umbrales de ocupación'));
  assert.ok(html.includes('No modifica el inventario'));
  assert.ok(html.includes('Formulario'));
});
