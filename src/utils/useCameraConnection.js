import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { deviceAdapter } from '../services/deviceAdapter';
import { createRoiOccupancyPoller } from './roiOccupancy';

// El estado procede del heartbeat del servidor, no de la edad de una foto.
export function useCameraConnection({ branchId, deviceId, accessToken }) {
  const scope = JSON.stringify([branchId, deviceId, accessToken]);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!branchId || !deviceId || !accessToken) return;
    const poller = createRoiOccupancyPoller({
      load: () => deviceAdapter.getDevice({ branchId, deviceId, accessToken }),
      onChange: state => setResult({ scope, ...state }),
    });
    poller.setActive(AppState.currentState == null || AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', state => poller.setActive(state === 'active'));
    return () => { poller.stop(); subscription.remove(); };
  }, [branchId, deviceId, accessToken, scope]);
  const device = result?.scope === scope && !result.error ? result.reading : null;
  return { online: typeof device?.online === 'boolean' ? device.online : null };
}
