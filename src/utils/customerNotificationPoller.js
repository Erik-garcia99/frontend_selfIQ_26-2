import { createRoiOccupancyPoller } from './roiOccupancy.js';

// Reutiliza el planificador existente, no su presentación ni mensajes de zonas.
// Mantiene la última bandeja confirmada ante fallos, nunca convierte error en cero.
export function createCustomerNotificationPoller({ load, onChange, ...timers }) {
  let data = null, revision = 0;
  return createRoiOccupancyPoller({
    ...timers, interval: 30000, load,
    onChange(state) {
      if (!state.loading && !state.error && state.reading) {
        data = state.reading; revision++;
      }
      onChange({ data, revision, loading: state.loading, error: !!state.error });
    },
  });
}
