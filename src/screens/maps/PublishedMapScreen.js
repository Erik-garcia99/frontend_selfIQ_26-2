import { useState } from 'react';
import { Info, Primary } from '../../components/layout';
import { MapPage, MapHeader } from '../../components/maps/MapUI';
import PublishedMap from '../../components/maps/PublishedMap';
import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { storeReturnRoute } from '../../utils/staffNavigation';
import { canEditMap } from '../../utils/validation';

export default function PublishedMapScreen({ go, params }) {
  const { user, accessToken } = useAuth();
  const { branchId, branches } = useDevices();
  const [gestureActive, setGestureActive] = useState(false);
  const fromProducts = params?.back === 'products';
  const back = fromProducts ? 'products' : storeReturnRoute(params);
  const sameBranch = !params?.branchId || params.branchId === branchId;
  return <MapPage go={go} scrollEnabled={!gestureActive}>
    <MapHeader title="Mapa del local" subtitle={branches?.find(branch => branch.id === branchId)?.name}
      back={fromProducts ? 'Productos' : back === 'home' ? 'Inicio' : 'Tienda'}
      onBack={() => go(back, fromProducts && sameBranch ? params.returnParams : undefined)} />
    {!sameBranch ? <Info>La sucursal cambió. Abre la ubicación desde sus productos.</Info> : null}
    {branchId ? <PublishedMap branchId={branchId} accessToken={accessToken} appearance="staff"
      highlightedShelfId={sameBranch ? params?.shelfId : undefined} onGestureActive={setGestureActive} />
      : <Info>Elige una sucursal desde la pestaña Tienda para consultar su mapa.</Info>}
    {branchId ? <Primary variant="light" onPress={() => go('shelves')}>Estantes de la tienda</Primary> : null}
    {branchId && canEditMap(user) ? <Primary variant="light" onPress={() => go('map-draft')}>Editar mapa</Primary> : null}
  </MapPage>;
}
