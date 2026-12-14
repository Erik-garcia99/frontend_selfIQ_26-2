// Inicio usa la calidad y el plazo enviados por el servidor, sin cifras de ejemplo.
export function homeReading(state, field) {
  const { data, branchId, stale, error, loading } = state;
  const value = data?.[field];
  const measuredAt = typeof data?.measured_at === 'string' ? new Date(data.measured_at) : null;
  const valid = Boolean(branchId && data?.branch_id === branchId
    && typeof value === 'number' && Number.isFinite(value)
    && (field !== 'occupancy' || (Number.isInteger(value) && value >= 0))
    && measuredAt && Number.isFinite(measuredAt.getTime())
    && typeof data.stale_after_seconds === 'number'
    && Number.isFinite(data.stale_after_seconds) && data.stale_after_seconds > 0);
  const expired = stale || data?.status === 'stale'
    || (valid && typeof data.age_seconds === 'number' && data.age_seconds >= data.stale_after_seconds);
  if (error) return { available: false, status: 'Sin conexión' };
  if (expired) return { available: false, status: 'Sin actualizar' };
  if (!valid || data.status !== 'ok') {
    return { available: false, status: loading ? 'Consultando…' : 'Sin información reciente' };
  }
  return { available: true, value, measuredAt };
}
