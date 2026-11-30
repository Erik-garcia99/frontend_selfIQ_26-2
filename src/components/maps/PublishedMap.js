import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';
import { Info, Primary } from '../layout';
import { mapService } from '../../services/mapService';
import { colors as C } from '../../theme/colors';
import MapViewport from './MapViewport';

export default function PublishedMap(props) {
  return <PublishedMapContent key={`${props.branchId}:${props.accessToken}:${props.refreshKey ?? 0}`} {...props} />;
}

export function PublishedMapContent({ branchId, accessToken, onGestureActive, highlightedShelfId }) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  useEffect(() => {
    let active = true;
    mapService.readPublished({ branchId, accessToken }).then(data => {
      if (active) setState({ loading: false, data, error: '' });
    }).catch(error => {
      if (active) setState({ loading: false, data: null,
        error: error.message || 'No se pudo cargar el mapa publicado.' });
    });
    return () => { active = false; };
  }, [branchId, accessToken, attempt]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', value => {
      if (value === 'active') {
        setState(previous => ({ ...previous, loading: true, error: '' }));
        setAttempt(previous => previous + 1);
      }
    });
    return () => subscription.remove();
  }, []);
  const reload = () => {
    setState(previous => ({ ...previous, loading: true, error: '' }));
    setAttempt(value => value + 1);
  };
  const { data } = state;
  const highlighted = data?.links?.find(link => link.shelf_id === highlightedShelfId)?.element_id;
  const selected = data?.links?.find(link => link.element_id === (selectedId || highlighted));
  return <View style={{ gap: 12, marginTop: 16 }}>
    <Text style={{ color: C.navy, fontWeight: '700', fontSize: 17 }}>Mapa publicado</Text>
    {state.loading ? <ActivityIndicator color={C.navy} /> : state.error ? <Info>{state.error}</Info>
      : !data?.document ? <Info>Esta sucursal todavía no tiene un mapa publicado. Puedes seguir usando la lista de estantes.</Info>
      : <>
        <Text style={{ color: C.muted }}>Versión publicada: {data.version}</Text>
        {data.status === 'needs_update' ? <Info title="El mapa necesita actualización">Algunos estantes ya no están disponibles. El croquis se conserva para orientarte, pero esas ubicaciones no se ofrecen.</Info> : null}
        <MapViewport document={data.document} mode="pan" selectedElementId={selectedId || highlighted || null}
          onSelectElement={setSelectedId} onGestureActive={onGestureActive} />
        {selected ? <Info title="Estante seleccionado">{selected.shelf_name}</Info> : null}
        {data.links?.length ? <View style={{ gap: 8 }}>
          <Text style={{ color: C.navy, fontWeight: '700' }}>Estantes colocados</Text>
          {data.links.map(link => <Primary key={link.element_id} variant="light"
            onPress={() => setSelectedId(link.element_id)}>{link.shelf_name}</Primary>)}
        </View> : <Info>Actualmente no hay estantes disponibles asociados a este croquis.</Info>}
      </>}
    <Primary variant="light" disabled={state.loading} onPress={reload}>Actualizar mapa publicado</Primary>
  </View>;
}
