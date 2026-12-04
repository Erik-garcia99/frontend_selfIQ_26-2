import { useState } from 'react';
import { Screen, Head, Info } from '../../components/layout';
import PublishedMap from '../../components/maps/PublishedMap';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { storeReturnRoute } from '../../utils/staffNavigation';

export default function PublishedMapScreen({ go, params }) {
  const { accessToken } = useAuth();
  const { branchId } = useDevices();
  const [gestureActive, setGestureActive] = useState(false);
  const back = storeReturnRoute(params);
  return <Screen go={go} active="panel" scrollEnabled={!gestureActive}>
    <Head title="Mapa del local" back={back === 'home' ? 'Inicio' : 'Tienda'} onBack={() => go(back)} />
    {branchId ? <PublishedMap branchId={branchId} accessToken={accessToken} onGestureActive={setGestureActive} />
      : <Info>Elige una sucursal desde la pestaña Tienda para consultar su mapa.</Info>}
  </Screen>;
}
