import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useData, useDevices } from './DeviceUI';
import { DevicesAction, DevicesNotice } from './DevicesUI';
import { registrationStyles as R } from '../../theme/deviceRegistration';
import { shelvesStyles as S } from '../../theme/shelves';

// Se monta dentro del panel nativo de Estantes. No ofrece mover productos.
export default function EquipmentMovePanel({ equipment, source, onMoved, onBusy }) {
  const d = useDevices();
  const shelvesState = useData('listShelves');
  const [targetId, setTargetId] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const camera = equipment.kind === 'camera';
  const options = (shelvesState.data || []).filter(shelf => shelf.id !== source.id);
  const destination = options.find(shelf => shelf.id === targetId);
  const available = shelf => !camera || (!shelf.cameraNodeId && Number(shelf.productCount) > 0);
  const ready = !shelvesState.loading && !shelvesState.error && destination && available(destination);

  async function move() {
    if (lock.current || !confirm || !ready) return;
    lock.current = true; setBusy(true); onBusy(true); setError('');
    try {
      const result = await d.mutate(camera ? 'moveCamera' : 'moveLight', {
        deviceId: equipment.deviceId, sourceShelfId: source.id, shelfId: destination.id,
        ...(camera ? {} : {
          lightId: equipment.id,
          expectedProductIds: (equipment.products || []).map(product => product.id),
        }),
      });
      if (!active.current) return;
      if (result?.deviceId !== equipment.deviceId || result.fromShelfId !== source.id
        || result.shelfId !== destination.id || typeof result.moved !== 'boolean'
        || (camera ? result.shelf?.cameraNodeId !== equipment.deviceId || result.shelf?.id !== destination.id
          : result.lightId !== equipment.id || result.channel !== equipment.channel)) throw new Error('unconfirmed');
      onMoved(`Asignación confirmada: ${equipment.name} está en ${destination.name}.${camera ? ' Revisa las zonas y prepara la cámara.' : ' Coloca la luz en ese estante y asigna su producto.'}`);
    } catch (failure) {
      if (active.current) setError(failure?.status === 409
        ? 'La asignación cambió o el equipo tiene una operación pendiente. Actualiza el estante y comprueba sus actividades antes de reintentar.'
        : failure?.status === 403
          ? 'No tienes permiso para cambiar esta asignación.'
          : 'No pudimos confirmar el cambio. Puedes reintentar con el mismo destino o actualizar el estante para comprobarlo.');
    } finally {
      lock.current = false;
      if (active.current) { setBusy(false); onBusy(false); }
    }
  }
  return <View style={R.section}>
    <Text style={R.heading}>{equipment.name}</Text>
    <Text style={R.copy}>Estante actual: {source.name}</Text>
    {error ? <DevicesNotice tone="error" title={error} /> : null}
    {!confirm ? <>
      <Text accessibilityRole="header" style={R.optionTitle}>Nuevo estante</Text>
      {shelvesState.loading ? <DevicesNotice title="Cargando estantes…" />
        : shelvesState.error ? <DevicesNotice tone="error" title="No pudimos cargar los estantes." />
          : <View accessibilityRole="radiogroup" accessibilityLabel="Nuevo estante" style={R.section}>
            {options.map(shelf => <Pressable key={shelf.id} accessibilityRole="radio" accessibilityLabel={shelf.name}
              accessibilityState={{ checked: shelf.id === targetId, disabled: !available(shelf) }}
              disabled={!available(shelf)} onPress={() => { setTargetId(shelf.id); setError(''); }}
              style={({ pressed }) => [R.option, shelf.id === targetId && R.selected, !available(shelf) && S.disabled, pressed && S.pressed]}>
              <Text style={R.optionTitle}>{shelf.name}</Text>
              {!available(shelf) ? <Text style={R.copy}>{shelf.cameraNodeId
                ? 'Ya tiene otra cámara' : 'Primero asocia productos a este estante'}</Text> : null}
            </Pressable>)}
            {!options.length ? <DevicesNotice title="No hay otros estantes en esta tienda." /> : null}
          </View>}
      <DevicesAction secondary onPress={shelvesState.reload}>Actualizar lista</DevicesAction>
      <DevicesAction disabled={!ready} onPress={() => setConfirm(true)}>Continuar</DevicesAction>
    </> : <>
      <DevicesNotice title={`De ${source.name} a ${destination?.name || 'estante no disponible'}`}>
        {camera
          ? 'Los productos y las zonas se quedan en sus estantes. Mueve físicamente la cámara; tendrás que revisar sus zonas y prepararla de nuevo.'
          : `La luz conservará su canal. Sus productos se quedarán en el estante actual.${equipment.products?.length
            ? ` Se quitará de esta luz la asociación con: ${equipment.products.map(product => product.name).join(', ')}.` : ''} Después coloca la luz en el destino y asigna su producto.`}
      </DevicesNotice>
      <DevicesAction disabled={!ready} loading={busy} loadingLabel="Cambiando estante…" onPress={move}>Confirmar cambio de estante</DevicesAction>
      <DevicesAction secondary disabled={busy} onPress={() => { setConfirm(false); setError(''); }}>Elegir otro estante</DevicesAction>
    </>}
  </View>;
}
