// F-29: estado visual de la batería del nodo de aforo.
// Los umbrales son los mismos que usa el backend para declarar la alerta.
export const BATTERY_LOW_PCT = 20;
export const BATTERY_FULL_PCT = 60;

export function batteryState(percent) {
  const value = typeof percent === 'number' && Number.isFinite(percent) ? percent : null;
  if (value === null) {
    return { level: 'unknown', label: 'Sin dato', tone: 'unavailable', percent: null, alert: false };
  }
  const clamped = Math.max(0, Math.min(100, value));
  if (clamped < BATTERY_LOW_PCT) {
    return { level: 'empty', label: 'Vacío', tone: 'critical', percent: clamped, alert: true };
  }
  if (clamped < BATTERY_FULL_PCT) {
    return { level: 'medium', label: 'Medio', tone: 'warning', percent: clamped, alert: false };
  }
  return { level: 'full', label: 'Lleno', tone: 'ok', percent: clamped, alert: false };
}
