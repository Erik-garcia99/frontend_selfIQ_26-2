import { useState } from 'react';
import { Screen, Head, Info } from '../../components/layout';
import PublishedMap from '../../components/maps/PublishedMap';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';

export default function PublishedMapScreen({ go }) {
  const { accessToken } = useAuth();
  const { branchId } = useDevices();
  const [gestureActive, setGestureActive] = useState(false);
  return <Screen go={go} active="panel" scrollEnabled={!gestureActive}>
    <Head title="Mapa del local" back="Panel" onBack={() => go('panel')} />
    {branchId ? <PublishedMap branchId={branchId} accessToken={accessToken} onGestureActive={setGestureActive} />
      : <Info>Selecciona una sucursal en el Panel para consultar su mapa.</Info>}
  </Screen>;
}
