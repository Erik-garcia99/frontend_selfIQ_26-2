import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getLatestBattery } from '../services/telemetryService';

// El nodo publica cada minuto; se consulta al mismo ritmo mientras la pantalla
// está visible. Al volver del segundo plano se refresca de inmediato.
const POLL_MS = 60000;

export function useBattery({ accessToken, branchId, deviceId, enabled = true }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!enabled || !accessToken || !branchId || !deviceId) return;
    let active = true;
    let foreground = !AppState.currentState || AppState.currentState === 'active';
    let inFlight = false;
    let timer;
    async function load() {
      if (!active || !foreground || inFlight) return;
      clearTimeout(timer);
      inFlight = true;
      setLoading(true);
      setError('');
      try {
        const value = await getLatestBattery({ branchId, deviceId, accessToken });
        if (active) setData(value);
      } catch (failure) {
        if (active) setError(failure.message);
      } finally {
        inFlight = false;
        if (active) setLoading(false);
        if (active && foreground) timer = setTimeout(load, POLL_MS);
      }
    }
    load();
    const subscription = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      clearTimeout(timer);
      if (foreground) load();
    });
    return () => { active = false; clearTimeout(timer); subscription.remove(); };
  }, [accessToken, branchId, deviceId, enabled, attempt]);

  return { data, loading, error, refresh };
}
