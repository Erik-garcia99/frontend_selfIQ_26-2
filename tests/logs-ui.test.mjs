import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORY_LABEL, SEVERITY_LABEL, eventLabel, logTitle } from '../src/utils/logMessages.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const screen = read('../src/screens/admin/LogsScreen.js');
const ui = read('../src/screens/admin/LogsUI.js');
const theme = read('../src/theme/logs.js');

test('Historial de cambios usa el marco del rediseño y la barra suave', () => {
  assert.match(screen, /<LogsPage go=\{go\}/);
  assert.match(ui, /appearance="soft"/);
  assert.match(ui, /go\('panel'\)/);
  assert.match(ui, /<BranchSwitcher appearance="home" \/>/);
  assert.match(ui, /Historial de cambios/);
  assert.equal(screen.includes('components/ui'), false);
});

test('los filtros son legibles y solo se aplican al pulsar la acción', () => {
  assert.match(screen, /<LogsChoices label="Categoría"/);
  assert.match(screen, /<LogsChoices label="Importancia"/);
  assert.match(screen, /function search\(next = filters\)/);
  assert.match(screen, /setApplied\(\{ \.\.\.next \}\)/);
  assert.match(screen, /Aplicar filtros/);
  assert.match(screen, /Ocultar filtros/);
  assert.equal(screen.includes('Categoría (configuration'), false);
  assert.equal(screen.includes('Severidad (info'), false);
});

test('el historial se muestra en páginas cortas para no traer todo de golpe', () => {
  assert.match(screen, /const PAGE_SIZE = 8;/);
  assert.match(screen, /offset: \(page - 1\) \* PAGE_SIZE, limit: PAGE_SIZE/);
  assert.match(screen, /<LogsPager page=\{page\} hasMore=\{hasMore\}/);
  assert.match(ui, /Página \{page\}\{hasMore \? '' : ' · última'\}/);
  assert.match(ui, /Página anterior/);
  assert.match(ui, /Página siguiente/);
  assert.equal(screen.includes('Cargar más'), false, 'Ya no se acumulan todos los registros');
  assert.match(screen, /setPager\(\{ branchId, page: 1 \}\)/);
});

test('carga, error, sin tienda y vacío no se confunden entre sí', () => {
  assert.match(screen, /No pudimos consultar el historial/);
  assert.match(screen, /Elige una tienda/);
  assert.match(screen, /No hay registros con esos filtros\./);
  assert.match(screen, /Consultando el historial…/);
  assert.match(screen, /setError\(failure\.message \|\| 'No pudimos cargar el historial\.'\)/);
});

test('las entradas usan lenguaje claro y no muestran identificadores técnicos', () => {
  assert.match(ui, /Ver solo este equipo/);
  assert.equal(ui.includes('nodo'), false);
  assert.equal(screen.includes('Ver solo este nodo'), false);
  assert.match(screen, /item\.severity !== 'info'/);
});

test('el panel del archivo descargable limita su altura y desplaza el texto', () => {
  assert.match(theme, /modal: \{ maxHeight: '88%', backgroundColor: T\.surface, borderRadius: 24, overflow: 'hidden' \}/);
  assert.match(theme, /csv: \{ maxHeight: 360/);
  assert.match(ui, /event\.stopPropagation\(\)/);
  assert.match(ui, /<Text selectable style=\{L\.csvText\}>/);
});

test('los eventos técnicos se traducen sin inventar los desconocidos', () => {
  assert.equal(CATEGORY_LABEL.configuration, 'Cambios');
  assert.equal(SEVERITY_LABEL.critical, 'Crítico');
  assert.equal(eventLabel('employee.password.reset'), 'Se cambió la contraseña de un empleado');
  assert.equal(eventLabel('evento.nuevo.desconocido'), 'evento nuevo desconocido');
  assert.equal(eventLabel(''), '');
  assert.equal(logTitle({ event_type: 'product.created' }), 'Se agregó un producto');
  assert.equal(logTitle({ event_type: 'product.created', message: 'Texto real del servidor' }), 'Texto real del servidor');
  assert.equal(logTitle({ category: 'alert' }), 'Avisos');
});
