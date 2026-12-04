import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { listAlerts } from '../services/alertsService.js';
import { createRoiOccupancyPoller } from './roiOccupancy.js';
import { trackNewAlerts } from './alertBadgeModel.js';

const AlertBadgeContext = createContext({ count: 0, markSeen: () => {} });
export const useAlertBadge = () => useContext(AlertBadgeContext);

// Un único polling por sesión de personal, vivo en StaffNavigator: avisa de
// episodios nuevos aunque el usuario esté en Inicio, Panel o Ajustes. Es un
// indicador dentro de la app; no hay push ni notificación del sistema.
export function AlertBadgeProvider({ branchId, accessToken, children }) {
  const scope = JSON.stringify([branchId, accessToken]);
  const [state, setState] = useState({ scope, count: 0 });
  const knownRef = useRef([]);

  useEffect(() => {
    knownRef.current = [];
    if (!branchId || !accessToken) return undefined;
    const poller = createRoiOccupancyPoller({
      load: () => listAlerts(accessToken, branchId, { status: 'active', limit: 50 }),
      onChange: next => {
        const tracked = trackNewAlerts(knownRef.current, next.reading?.items || []);
        knownRef.current = tracked.ids;
        setState({ scope, count: tracked.count });
      },
      interval: 10000,
    });
    poller.setActive(AppState.currentState == null || AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', value =>
      poller.setActive(value === 'active'));
    return () => {
      subscription.remove();
      poller.stop();
    };
  }, [scope, branchId, accessToken]);

  const markSeen = () => setState({ scope, count: 0 });
  const count = state.scope === scope ? state.count : 0;
  return <AlertBadgeContext.Provider value={{ count, markSeen }}>
    {children}
  </AlertBadgeContext.Provider>;
}
