import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Info, Primary } from '../layout';
import { deviceAdapter } from '../../services/deviceAdapter';
import { colors as C } from '../../theme/colors';

// Solo reconoce estantes existentes. No crea productos ni modifica hardware.
export default function MapAssociations({ branchId, accessToken, elements, links, selectedId, onAssign, onOpenShelves, disabled = false }) {
  const [state, setState] = useState({ loading: true, shelves: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  const [choice, setChoice] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState('');
  useEffect(() => {
    let active = true;
    deviceAdapter.listShelves({ branchId, accessToken }).then(shelves => {
      if (active) setState({ loading: false, shelves, error: '' });
    }).catch(error => {
      if (active) setState({ loading: false, shelves: [], error: error.message || 'No se pudieron cargar los estantes.' });
    });
    return () => { active = false; };
  }, [branchId, accessToken, attempt]);
  useEffect(() => {
    if (!choice) return;
    let active = true;
    deviceAdapter.readShelf({ branchId, accessToken, shelfId: choice }).then(value => {
      if (active) setDetail(value);
    }).catch(error => { if (active) setDetailError(error.message || 'El estante ya no está disponible.'); });
    return () => { active = false; };
  }, [branchId, accessToken, choice]);
  const refresh = () => {
    setState(previous => ({ ...previous, loading: true, error: '' }));
    setChoice(null); setDetail(null); setDetailError(''); setAttempt(value => value + 1);
  };
  const selected = elements.find(element => element.id === selectedId);
  const link = links.find(item => item.element_id === selectedId);
  const placed = new Set(links.map(item => item.shelf_id));
  const missing = !state.loading && !state.error ? links.filter(item => !state.shelves.some(shelf => shelf.id === item.shelf_id)) : [];
  return <View style={{ gap: 12 }}>
    <Text style={{ color: C.navy, fontWeight: '700', fontSize: 17 }}>Asociar estantes</Text>
    <Info>Selecciona una figura del mapa y el estante que representa. Paredes, puertas y otras referencias pueden quedarse sin estante. No se cambian sus productos, cámara ni luces.</Info>
    {state.loading ? <ActivityIndicator color={C.navy} /> : state.error ? <Info>{state.error}</Info> : <>
      {missing.map(item => <Info key={item.element_id} title="Asociación no disponible">
        {elements.find(element => element.id === item.element_id)?.label || 'Una figura'} apunta a un estante que ya no está disponible. Selecciona esa figura y quita o cambia su asociación.
      </Info>)}
      <Text style={{ color: C.muted }}>Estantes activos sin colocar: {state.shelves.filter(shelf => !placed.has(shelf.id)).length}</Text>
      {!state.shelves.length ? <Info>No hay estantes activos. Puedes guardar el borrador, pero para publicar necesitas asociar al menos uno.</Info> : null}
      {!selected ? <Info>Selecciona una figura del dibujo o de la lista para asociarla.</Info> : <>
        <Text style={{ color: C.navy }}>Figura: {selected.label || 'Sin nombre'}</Text>
        <Text style={{ color: C.muted }}>Estante: {link ? state.shelves.find(shelf => shelf.id === link.shelf_id)?.name || 'No disponible' : 'Sin asociación (referencia visual)'}</Text>
        {link ? <Primary variant="light" disabled={disabled} onPress={() => { onAssign(null); setChoice(null); setDetail(null); }}>Dejar figura sin estante</Primary> : null}
        {state.shelves.map(shelf => {
          const other = links.find(item => item.shelf_id === shelf.id && item.element_id !== selectedId);
          return <View key={shelf.id} style={{ gap: 4 }}>
            <Text style={{ color: C.navy, fontWeight: '700' }}>{shelf.name}</Text>
            <Text style={{ color: C.muted }}>{shelf.location || 'Sin referencia de ubicación'} · {shelf.productCount} productos previstos · {shelf.lightCount} luces{ shelf.cameraName ? ` · Cámara: ${shelf.cameraName}` : ''}</Text>
            {other ? <Text style={{ color: C.muted }}>Ya colocado en {elements.find(element => element.id === other.element_id)?.label || 'otra figura'}</Text>
              : <Primary variant="light" disabled={disabled} onPress={() => {
                if (choice === shelf.id) return;
                setDetail(null); setDetailError(''); setChoice(shelf.id);
              }}>Revisar {shelf.name}</Primary>}
          </View>;
        })}
      </>}
      {choice ? detailError ? <Info>{detailError}</Info> : !detail ? <ActivityIndicator color={C.navy} /> : <View style={{ gap: 8 }}>
        <Text style={{ color: C.navy, fontWeight: '700' }}>{detail.name}</Text>
        <Text style={{ color: C.muted }}>Productos previstos: {detail.products?.map(product => `${product.name}${product.active === false ? ' (inactivo)' : ''}`).join(', ') || 'Ninguno'}</Text>
        <Text style={{ color: C.muted }}>Cámara: {detail.cameraName || 'Sin cámara asociada'}</Text>
        <Text style={{ color: C.muted }}>Luces: {detail.lights?.map(light => `${light.name}${light.products?.length ? ` (${light.products.map(product => product.name).join(', ')})` : ''}`).join(', ') || 'Sin luces asociadas'}</Text>
        <Primary disabled={disabled} onPress={() => { onAssign(choice); setChoice(null); setDetail(null); }}>Asociar este estante a la figura</Primary>
      </View> : null}
    </>}
    <Primary variant="light" disabled={state.loading || disabled} onPress={refresh}>Actualizar lista de estantes</Primary>
    <Primary variant="light" disabled={disabled} onPress={onOpenShelves}>Abrir Estantes</Primary>
  </View>;
}
