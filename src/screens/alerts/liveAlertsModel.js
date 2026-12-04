import { isUuid } from '../../utils/validation.js';

export const typeLabels = {
  stock_low: 'Nivel bajo en repisa', stock_empty: 'Repisa vacía', discrepancy: 'Diferencia de existencias',
  environment: 'Ambiente', battery_low: 'Batería baja',
  node_offline: 'Equipo sin conexión', gateway_offline: 'Equipo principal sin conexión',
};
export const statusLabels = { open: 'Pendiente', acknowledged: 'Vista', resolved: 'Resuelta' };
export const severityLabels = { info: 'Información', warning: 'Aviso', critical: 'Urgente' };
const descriptions = {
  stock_low: 'Hay poca disponibilidad en la repisa.',
  stock_empty: 'La repisa aparece vacía.',
  discrepancy: 'Hay una diferencia que necesita revisión.',
  environment: 'Revisa las condiciones de la tienda.',
  battery_low: 'Revisa la batería del equipo.',
  node_offline: 'No hemos recibido información reciente de este equipo.',
  gateway_offline: 'El equipo principal perdió conexión.',
};

export function alertDescription(alert) {
  const text = String(alert.message || '').trim();
  const internal = /\b(heartbeat|gateway|mqtt|roi|sku|uuid|http|backend|sql|traceback)\b|https?:\/\/|[0-9a-f]{8}-[0-9a-f]{4}-/i;
  return text && !internal.test(text) ? text : descriptions[alert.alert_type] || 'Esta situación necesita revisión.';
}

export function formatAlertDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('es-MX', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) : '';
}

// Se prioriza solo la página recibida; no se inventa un total ni se altera la consulta.
export function prioritizeAlerts(items = []) {
  const order = { open: 0, acknowledged: 1, resolved: 2 };
  const importance = { critical: 0, warning: 1, info: 2 };
  return [...items].sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3)
    || (importance[a.severity] ?? 3) - (importance[b.severity] ?? 3));
}

export function checksIncomplete(result) {
  return !formatAlertDate(result?.monitor?.last_success_at) || result.monitor.error
    || !formatAlertDate(result?.visual_monitor?.last_success_at) || result.visual_monitor.error
    || Object.values(result.sources || {}).some(value => value === 'not_connected');
}

function dateText(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}` : '';
}

export const filterDraft = filters => ({
  alert_type: filters.alert_type || '', severity: filters.severity || '',
  since: dateText(filters.since), until: dateText(filters.until),
  node_id: filters.node_id || '', product_id: filters.product_id || '',
});

function dateBoundary(text, end) {
  if (!text.trim()) return '';
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, day, month, year] = match.map(Number);
  if (year < 1) return null;
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.toISOString();
}

export function applyAlertFilters(draft) {
  const errors = {};
  const since = dateBoundary(draft.since, false);
  const until = dateBoundary(draft.until, true);
  if (since === null) errors.since = 'Escribe una fecha válida: día/mes/año.';
  if (until === null) errors.until = 'Escribe una fecha válida: día/mes/año.';
  if (since && until && since > until) errors.until = 'El final debe ser igual o posterior al inicio.';
  for (const [field, name] of [['node_id', 'equipo'], ['product_id', 'producto']]) {
    if (draft[field].trim() && !isUuid(draft[field])) errors[field] = `Revisa el código del ${name}.`;
  }
  return { errors, filters: {
    ...draft, since, until, node_id: draft.node_id.trim(), product_id: draft.product_id.trim(), offset: 0,
  } };
}
