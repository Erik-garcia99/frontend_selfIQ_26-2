// These are historical readings, not a new freshness policy or live telemetry.
export function deviceReading(value, unit) {
  return typeof value === 'number' && Number.isFinite(value) ? `${value} ${unit}` : null;
}

export function deviceDate(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}
