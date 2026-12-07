import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getNotifications } from '../services/notificationService';
import { createCustomerNotificationPoller } from '../utils/customerNotificationPoller';

const empty = { unreadCount: null, revision: 0, loading: true, error: false, refresh: () => {} };
const Context = createContext(empty);
export const useCustomerInbox = () => useContext(Context);

// Un solo contador para el cliente, sin conectar alertas operativas del personal.
export function CustomerInboxProvider({ accessToken, children }) {
  const [result, setResult] = useState(null);
  const controller = useRef(null);
  useEffect(() => {
    if (!accessToken) return undefined;
    const poller = createCustomerNotificationPoller({
      load: () => getNotifications(accessToken, { page: 1, pageSize: 1 }),
      onChange: state => setResult({ ...state, session: accessToken }),
    });
    controller.current = poller;
    poller.setActive(AppState.currentState == null || AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', state => poller.setActive(state === 'active'));
    return () => { controller.current = null; subscription.remove(); poller.stop(); };
  }, [accessToken]);
  const refresh = useCallback(() => controller.current?.refresh(), []);
  const current = result?.session === accessToken ? result : null;
  return <Context.Provider value={{
    unreadCount: current?.data?.unread_count ?? null, revision: current?.revision || 0,
    loading: current?.loading ?? true, error: current?.error || false, refresh,
  }}>{children}</Context.Provider>;
}
