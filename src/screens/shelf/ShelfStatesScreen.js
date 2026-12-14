import { useAuth } from '../../context/AuthContext';
import { useDevices } from '../../context/DeviceContext';
import { useShelfStates } from '../../utils/useShelfStates';
import { canManage } from '../../utils/validation';
import { ShelfStateCard, ShelfStatesAction, ShelfStatesNotice, ShelfStatesPage } from './ShelfStatesUI';

export default function ShelfStatesScreen({ go }) {
  const { user, accessToken } = useAuth();
  const { branchId } = useDevices();
  const { states, loading, error, refresh } = useShelfStates({ branchId, accessToken });

  return <ShelfStatesPage go={go} busy={loading}>
    {error ? <ShelfStatesNotice tone="error" title="No se pudo consultar">{error}</ShelfStatesNotice> : null}
    {!branchId ? <ShelfStatesNotice title="Elige una tienda">Selecciona una tienda para consultar la ocupación por cámara.</ShelfStatesNotice> : null}
    {loading && !states ? <ShelfStatesNotice title="Consultando ocupación">Obteniendo las lecturas de las zonas observadas por tus cámaras…</ShelfStatesNotice> : null}
    {states && states.length === 0 ? <ShelfStatesNotice title="Sin zonas configuradas">Todavía no hay zonas de cámara configuradas en esta tienda.</ShelfStatesNotice> : null}
    {(states || []).map(state => <ShelfStateCard key={state.roi_id} state={state}
      canEdit={canManage(user)} onEdit={() => go('thresholds')} />)}
    <ShelfStatesAction onPress={refresh} secondary loading={loading}
      loadingLabel="Actualizando…">Actualizar lecturas</ShelfStatesAction>
  </ShelfStatesPage>;
}
