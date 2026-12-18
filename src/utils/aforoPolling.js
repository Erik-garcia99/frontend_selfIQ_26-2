import { createRoiOccupancyPoller } from './roiOccupancy.js';

export const AFORO_POLL_MS = 30000;

// Reuse only the single-flight scheduler, not the shelf ROI presentation.
export function createAforoPoller({ load, onChange, ...timers }) {
  let data = null;
  return createRoiOccupancyPoller({
    ...timers, interval: AFORO_POLL_MS, load,
    onChange: state => {
      if (!state.loading && !state.error) data = state.reading;
      onChange({
        data,
        loading: state.loading,
        error: state.error ? 'No se pudo actualizar el aforo. Intenta de nuevo.' : '',
      });
    },
  });
}
